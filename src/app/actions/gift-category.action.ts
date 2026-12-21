'use server';

/**
 * Server Actions — Categorias de Presentes (ETAPA 06.4)
 *
 * SEM exclusão definitiva: desativar (active=false) é a operação reversível;
 * presentes já vinculados à categoria não são afetados (categoria inativa
 * some dos seletores novos, permanece visível nos presentes existentes).
 *
 * SEGURANÇA: requireAdminSession() em ambas; validação com os schemas
 * compartilhados (client+server, sem regra duplicada).
 */

import { requireAdminSession } from '@/lib/auth/admin-session';
import { getEventId } from '@/lib/firebase/event-id';
import { createCategory, updateCategory } from '@/lib/repositories/gift-category.repository';
import { writeGiftAudit } from '@/lib/repositories/gift-audit.repository';
import { giftCategoryCreateSchema, giftCategoryUpdateSchema } from '@/lib/gifts/schemas';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type { ApiResponse } from '@/types';

function zodMessage(error: { errors: Array<{ path: Array<string | number>; message: string }> }): string {
	return error.errors.map((e) => `${e.path.join('.') || 'formulário'}: ${e.message}`).join('; ');
}

export async function createGiftCategoryAction(
	formData: Record<string, unknown>,
): Promise<ApiResponse<{ categoryId: string }>> {
	let uid: string;
	try {
		uid = (await requireAdminSession()).uid;
	} catch {
		return { success: false, error: 'Sessão administrativa inválida ou expirada. Faça login novamente.' };
	}

	const parsed = giftCategoryCreateSchema.safeParse(formData);
	if (!parsed.success) {
		return { success: false, error: zodMessage(parsed.error) };
	}
	const data = parsed.data;
	const eventId = getEventId();

	const result = await createCategory(eventId, {
		name: data.name,
		slug: data.slug,
		description: data.description,
		icon: data.icon,
		sortOrder: data.sortOrder,
		active: data.active,
	});
	if (!result.success || !result.categoryId) {
		return { success: false, error: result.error || 'Não foi possível criar a categoria.' };
	}

	await writeGiftAudit(eventId, {
		action: 'category.created',
		actorId: uid,
		targetId: result.categoryId,
		targetType: 'category',
		operationId: `category-create:${result.categoryId}:${Date.now()}`,
		metadata: { slug: data.slug },
	});
	revalidatePath('/admin/presentes/categorias');
	return { success: true, data: { categoryId: result.categoryId } };
}

export async function updateGiftCategoryAction(
	formData: Record<string, unknown>,
): Promise<ApiResponse<{ categoryId: string }>> {
	let uid: string;
	try {
		uid = (await requireAdminSession()).uid;
	} catch {
		return { success: false, error: 'Sessão administrativa inválida ou expirada. Faça login novamente.' };
	}

	const categoryId = z.string().min(1).max(64).safeParse(formData.categoryId);
	if (!categoryId.success) {
		return { success: false, error: 'Categoria inválida.' };
	}
	const rest: Record<string, unknown> = { ...formData };
	delete rest.categoryId;
	const parsed = giftCategoryUpdateSchema.safeParse(rest);
	if (!parsed.success) {
		return { success: false, error: zodMessage(parsed.error) };
	}
	if (Object.keys(parsed.data).length === 0) {
		return { success: false, error: 'Nenhuma alteração informada.' };
	}

	const eventId = getEventId();

	const result = await updateCategory(eventId, categoryId.data, parsed.data);
	if (!result.success) {
		return { success: false, error: result.error || 'Não foi possível salvar a categoria.' };
	}

	await writeGiftAudit(eventId, {
		action: 'category.updated',
		actorId: uid,
		targetId: categoryId.data,
		targetType: 'category',
		operationId: `category-update:${categoryId.data}:${Date.now()}`,
		metadata: { fields: Object.keys(parsed.data) },
	});
	revalidatePath('/admin/presentes/categorias');
	return { success: true, data: { categoryId: categoryId.data } };
}