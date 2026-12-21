'use server';

/**
 * Server Actions — Atualização Seletiva de Metadados (ETAPA 06.3, §21)
 *
 * Fluxo em duas etapas com o contrato da ETAPA 05:
 * 1. preview: re-importa a URL (cache da ETAPA 05) e monta a tabela
 *    valor atual × novo valor (buildMergeProposal) para a UI;
 * 2. apply: o administrador ESCOLHE os campos (selectedFields); applyMerge
 *    aplica SOMENTE a escolha, com merge explícito por campo.
 *
 * ORIGENS POR CAMPO (imported × admin) persistidas em
 * gift.metadataFieldOrigins — campo com origem 'admin' nunca é
 * sobrescrito sem seleção explícita.
 *
 * LIMITAÇÃO DOCUMENTADA: Gift persiste apenas os campos de catálogo
 * (título, descrição, imagens, preço, moeda, loja, canonicalUrl).
 * brand/model/sku/gtin/variants/storeAvailability aparecem na prévia
 * como referência, mas NÃO são persistidos (o domínio não os suporta;
 * mudança de schema é decisão de etapa futura).
 *
 * SEGURANÇA: requireAdminSession() em ambas; extração exclusivamente
 * pela camada segura 05.2 (createImportService).
 */

import { z } from 'zod';
import { requireAdminSession } from '@/lib/auth/admin-session';
import { getEventId } from '@/lib/firebase/event-id';
import { getGift, updateGiftBasic } from '@/lib/repositories/gift-catalog.repository';
import { createImportService, ImportRejectedError } from '@/lib/gifts/metadata/import-service';
import { buildMergeProposal, applyMerge, type MergeableField } from '@/lib/gifts/metadata/merge-policy';
import type { ImportPreview } from '@/lib/gifts/metadata/import-contract';
import type { MergeProposal } from '@/lib/gifts/metadata/merge-policy';
import { revalidatePath } from 'next/cache';
import type { ApiResponse } from '@/types';

/** Campos de merge que EXISTEM no domínio Gift (persistíveis). */
const PERSISTABLE = ['title', 'description', 'mainImageUrl', 'additionalImageUrls', 'estimatedPriceInCents', 'currency', 'storeName', 'canonicalUrl'] as const satisfies readonly MergeableField[];

const PREVIEW_STATUSES_OK = new Set(['complete', 'partial']);

function currentOfGift(gift: NonNullable<Awaited<ReturnType<typeof getGift>>>) {
	return {
		title: gift.title,
		description: gift.description,
		mainImageUrl: gift.imageUrl,
		additionalImageUrls: gift.additionalImages?.length ? gift.additionalImages : undefined,
		estimatedPriceInCents: gift.estimatedPriceInCents,
		currency: gift.currency,
		storeName: gift.storeName,
		canonicalUrl: gift.canonicalUrl,
	};
}

async function extractForMerge(giftId: string, url: string, uid: string): Promise<{ preview: ImportPreview; proposal: MergeProposal } | { error: string }> {
	const gift = await getGift(getEventId(), giftId);
	if (!gift) return { error: 'Presente não encontrado.' };
	try {
		const svc = createImportService({ authorize: async () => uid });
		const preview = await svc.importUrl(url);
		if (!preview.metadata || !PREVIEW_STATUSES_OK.has(preview.status)) {
			const msgs: Record<string, string> = {
				store_blocked: 'A loja bloqueou a extração. Você pode tentar novamente ou editar manualmente.',
				timeout: 'A loja demorou para responder. Tente novamente em instantes.',
				usage_limited: 'Limite de utilização excedido. Tente mais tarde.',
				blocked_by_security: 'A URL informada não é permitida.',
			};
			return { error: msgs[preview.status] ?? 'A extração não produziu dados de produto desta URL.' };
		}
		const proposal = buildMergeProposal(currentOfGift(gift), gift.metadataFieldOrigins ?? {}, preview.metadata);
		return { preview, proposal };
	} catch (e) {
		if (e instanceof ImportRejectedError) return { error: e.message };
		return { error: 'Não foi possível importar a URL agora. Tente novamente.' };
	}
}

export async function previewGiftMetadataUpdateAction(
	formData: Record<string, unknown>,
): Promise<ApiResponse<{ preview: ImportPreview; proposal: MergeProposal }>> {
	let uid: string;
	try {
		uid = (await requireAdminSession()).uid;
	} catch {
		return { success: false, error: 'Sessão administrativa inválida ou expirada. Faça login novamente.' };
	}
	const giftId = z.string().min(1).max(64).safeParse(formData.giftId);
	const url = z.string().trim().url().max(2000).safeParse(formData.url);
	if (!giftId.success || !url.success) return { success: false, error: 'Informe o presente e uma URL válida.' };

	const result = await extractForMerge(giftId.data, url.data, uid);
	if ('error' in result) return { success: false, error: result.error };
	return { success: true, data: { preview: result.preview, proposal: result.proposal } };
}

export async function applyGiftMetadataUpdateAction(
	formData: Record<string, unknown>,
): Promise<ApiResponse<{ updated: string[] }>> {
	let uid: string;
	try {
		uid = (await requireAdminSession()).uid;
	} catch {
		return { success: false, error: 'Sessão administrativa inválida ou expirada. Faça login novamente.' };
	}
	const giftId = z.string().min(1).max(64).safeParse(formData.giftId);
	if (!giftId.success) return { success: false, error: 'Presente inválido.' };
	const selected = z.array(z.enum(PERSISTABLE)).max(PERSISTABLE.length).safeParse(formData.selectedFields ?? []);
	if (!selected.success) return { success: false, error: 'Campos selecionados inválidos.' };

	const gift = await getGift(getEventId(), giftId.data);
	if (!gift) return { success: false, error: 'Presente não encontrado.' };

	// Re-extração determinística (cache 05 torna o custo desprezível).
	const url = gift.productUrl;
	const result = await extractForMerge(giftId.data, url, uid);
	if ('error' in result) return { success: false, error: result.error };

	// setOrigin registra o mapa de origens usado pelo próximo merge.
	const nextOrigins: Record<string, 'imported' | 'admin'> = { ...(gift.metadataFieldOrigins ?? {}) };
	const merge = applyMerge({
		proposal: result.proposal,
		selectedFields: selected.data,
		setOrigin: (field, origin) => {
			nextOrigins[field] = origin;
		},
	});
	const u = merge.updated as Partial<Record<MergeableField, unknown>>;
	const origins = nextOrigins;

	const patch: Record<string, unknown> = { metadataFieldOrigins: origins, metadataSource: 'extraction', metadataFetchedAt: new Date() };
	if (u.title !== undefined) patch.title = u.title;
	if (u.description !== undefined) patch.description = u.description;
	if (u.mainImageUrl !== undefined) patch.imageUrl = u.mainImageUrl;
	if (u.additionalImageUrls !== undefined) patch.additionalImages = u.additionalImageUrls;
	if (u.estimatedPriceInCents !== undefined) patch.estimatedPriceInCents = u.estimatedPriceInCents;
	if (u.currency !== undefined) patch.currency = u.currency;
	if (u.storeName !== undefined) patch.storeName = u.storeName;
	if (u.canonicalUrl !== undefined) patch.canonicalUrl = u.canonicalUrl;

	const write = await updateGiftBasic(getEventId(), giftId.data, patch, uid);
	if (!write.success) return { success: false, error: 'Não foi possível aplicar os campos escolhidos.' };
	revalidatePath('/admin/presentes');
	revalidatePath(`/admin/presentes/${giftId.data}`);
	return { success: true, data: { updated: Object.keys(u) } };
}