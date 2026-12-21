'use server';

/**
 * Server Action — Criar Presente (ETAPA 06.3)
 *
 * SEGURANÇA: requireAdminSession() primeiro; validação com giftCreateSchema
 * da ETAPA 04 (nunca o schema integral do documento); storeDomain derivado
 * DO HOSTNAME da URL (nunca do cliente).
 *
 * DUPLICATOS (§22 do briefing): compara a URL da prévia com presentes já
 * cadastrados via buildCompareKey (rastreio removido, identidade de
 * variante preservada — mesmo critério da ETAPA 05). Duplicata provável
 * NÃO impede o cadastro: retorna aviso com o presente existente e exige
 * confirmação explícita (confirmDuplicate) — proteção também contra
 * duplo clique com mesmo conteúdo.
 */

import { z } from 'zod';
import { requireAdminSession } from '@/lib/auth/admin-session';
import { getEventId } from '@/lib/firebase/event-id';
import { giftCreateSchema } from '@/lib/gifts/schemas';
import { createGift, listGiftsAdmin } from '@/lib/repositories/gift-catalog.repository';
import { writeGiftAudit } from '@/lib/repositories/gift-audit.repository';
import { buildCompareKey } from '@/lib/gifts/metadata/url-normalizer';
import { revalidatePath } from 'next/cache';
import type { ApiResponse } from '@/types';
import type { Gift } from '@/lib/gifts/types';

const inputSchema = giftCreateSchema.extend({
	publish: z.boolean().default(false),
	confirmDuplicate: z.boolean().default(false),
});

export interface DuplicateWarning {
	giftId: string;
	title: string;
	productUrl: string;
}

export type CreateGiftResult = { duplicateWarning?: DuplicateWarning };

function compareKey(url: string): string | null {
	try {
		return buildCompareKey(new URL(url));
	} catch {
		return null;
	}
}

async function findDuplicate(eventId: string, url: string): Promise<Gift | null> {
	const key = compareKey(url);
	if (!key) return null;
	const gifts = await listGiftsAdmin(eventId);
	return gifts.find((g) => compareKey(g.productUrl) === key) ?? null;
}

export async function createGiftAction(
	formData: Record<string, unknown>,
): Promise<ApiResponse<CreateGiftResult>> {
	let sessionUid: string;
	try {
		const session = await requireAdminSession();
		sessionUid = session.uid;
	} catch {
		return { success: false, error: 'Sessão administrativa inválida ou expirada. Faça login novamente.' };
	}

	const parsed = inputSchema.safeParse({ ...formData, storeName: formData.storeName ?? '' });
	if (!parsed.success) {
		return {
			success: false,
			error: parsed.error.errors.map((e) => `${e.path.join('.') || 'formulário'}: ${e.message}`).join('; '),
		};
	}
	const data = parsed.data;
	const eventId = getEventId();

	const duplicate = await findDuplicate(eventId, data.productUrl);
	if (duplicate && !data.confirmDuplicate) {
		return {
			success: false,
			error: 'Já existe um presente com esta URL na lista.',
			data: {
				duplicateWarning: { giftId: duplicate.id, title: duplicate.title, productUrl: duplicate.productUrl },
			},
		};
	}

	let storeDomain = '';
	try {
		storeDomain = new URL(data.productUrl).hostname;
	} catch {
		return { success: false, error: 'URL do produto inválida.' };
	}

	const result = await createGift(
		eventId,
		{
			title: data.title,
			description: data.description || undefined,
			productUrl: data.productUrl,
			imageUrl: data.imageUrl || undefined,
			additionalImages: data.additionalImages,
			storeName: data.storeName,
			storeDomain,
			categoryId: data.categoryId,
			estimatedPriceInCents: data.estimatedPriceInCents ?? undefined,
			currency: data.currency,
			desiredQuantity: data.desiredQuantity,
			featured: data.featured,
			sortOrder: data.sortOrder,
			publish: data.publish,
		},
		sessionUid,
	);
	if (!result.success || !result.giftId) {
		return { success: false, error: 'Não foi possível salvar o presente. Tente novamente.' };
	}

	await writeGiftAudit(eventId, {
		action: 'gift.created',
		actorId: sessionUid,
		targetId: result.giftId,
		targetType: 'gift',
		operationId: `create:${result.giftId}:${Date.now()}`,
		metadata: { published: data.publish, duplicateConfirmed: Boolean(duplicate && data.confirmDuplicate) },
	});
	revalidatePath('/admin/presentes');
	return { success: true, data: {} };
}