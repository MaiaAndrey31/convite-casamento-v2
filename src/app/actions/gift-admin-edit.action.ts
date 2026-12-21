'use server';

/**
 * Server Actions — Editar Presente (ETAPA 06.3)
 *
 * Separação deliberada (regra do domínio da ETAPA 04):
 * - updateGiftAction: campos NÃO numéricos via updateGiftBasic
 *   (FORBIDDEN_FIELDS bloqueia mass assignment no repositório);
 * - setGiftQuantityAction: desiredQuantity SOMENTE via operação
 *   transacional setGiftDesiredQuantity (I3 — nunca abaixo do
 *   comprometido; exige lista habilitada — FEATURE_DISABLED documentado);
 * - setGiftPublicationAction: transições pela máquina de estados.
 *
 * SEGURANÇA: requireAdminSession() em todas.
 */

import { z } from 'zod';
import { requireAdminSession } from '@/lib/auth/admin-session';
import { getEventId } from '@/lib/firebase/event-id';
import { giftUpdateSchema, giftPublicationActionSchema, quantity } from '@/lib/gifts/schemas';
import { updateGiftBasic, setGiftPublication } from '@/lib/repositories/gift-catalog.repository';
import { setGiftDesiredQuantity } from '@/lib/gifts/operations/admin';
import { revalidatePath } from 'next/cache';
import type { ApiResponse } from '@/types';

const giftIdSchema = z.string().min(1).max(64);

export async function updateGiftAction(
	formData: Record<string, unknown>,
): Promise<ApiResponse<{ giftId: string }>> {
	let sessionUid: string;
	try {
		sessionUid = (await requireAdminSession()).uid;
	} catch {
		return { success: false, error: 'Sessão administrativa inválida ou expirada. Faça login novamente.' };
	}

	const giftIdParsed = giftIdSchema.safeParse(formData.giftId);
	if (!giftIdParsed.success) {
		return { success: false, error: 'Presente inválido.' };
	}
	const rest: Record<string, unknown> = { ...formData };
	delete rest.giftId;
	const parsed = giftUpdateSchema.safeParse(rest);
	if (!parsed.success) {
		return {
			success: false,
			error: parsed.error.errors.map((e: { path: Array<string | number>; message: string }) => `${e.path.join('.') || 'formulário'}: ${e.message}`).join('; '),
		};
	}
	const giftId = giftIdParsed.data;
	// desiredQuantity NUNCA entra no patch básico (FORBIDDEN_FIELDS no
	// repositório) — muda somente via setGiftQuantityAction (transação I3).
	const patch: Record<string, unknown> = { ...parsed.data };
	delete patch.desiredQuantity;
	const eventId = getEventId();

	// Campos undefined não entram no patch (não apagam dados por omissão).
	const cleanPatch: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(patch)) {
		if (value !== undefined) cleanPatch[key] = value;
	}
	if (Object.keys(cleanPatch).length === 0) {
		return { success: false, error: 'Nenhuma alteração informada.' };
	}

	const result = await updateGiftBasic(eventId, giftId, cleanPatch, sessionUid);
	if (!result.success) {
		return { success: false, error: 'Não foi possível salvar as alterações. Tente novamente.' };
	}
	revalidatePath('/admin/presentes');
	revalidatePath(`/admin/presentes/${giftId}`);
	return { success: true, data: { giftId } };
}

const quantitySchema = z.object({
	giftId: z.string().min(1).max(64),
	newQuantity: quantity,
	reason: z.string().trim().max(500).optional(),
});

export async function setGiftQuantityAction(
	formData: Record<string, unknown>,
): Promise<ApiResponse<{ giftId: string }>> {
	let sessionUid: string;
	try {
		sessionUid = (await requireAdminSession()).uid;
	} catch {
		return { success: false, error: 'Sessão administrativa inválida ou expirada. Faça login novamente.' };
	}
	const parsed = quantitySchema.safeParse(formData);
	if (!parsed.success) {
		return { success: false, error: 'Quantidade inválida (inteiro entre 1 e 99).' };
	}

	const result = await setGiftDesiredQuantity(
		{ eventId: getEventId(), actorUid: sessionUid },
		{ giftId: parsed.data.giftId, newQuantity: parsed.data.newQuantity, reason: parsed.data.reason },
	);
	if (!result.success) {
		// OpResult já traz mensagem de domínio específica (I3, FEATURE_DISABLED…).
		return { success: false, error: result.error ?? 'Não foi possível alterar a quantidade.' };
	}
	revalidatePath('/admin/presentes');
	revalidatePath(`/admin/presentes/${parsed.data.giftId}`);
	return { success: true, data: { giftId: parsed.data.giftId } };
}

export async function setGiftPublicationAction(
	formData: Record<string, unknown>,
): Promise<ApiResponse<{ giftId: string }>> {
	let sessionUid: string;
	try {
		sessionUid = (await requireAdminSession()).uid;
	} catch {
		return { success: false, error: 'Sessão administrativa inválida ou expirada. Faça login novamente.' };
	}
	const giftIdParsed = giftIdSchema.safeParse(formData.giftId);
	const parsed = giftPublicationActionSchema.safeParse(formData);
	if (!giftIdParsed.success || !parsed.success) {
		return { success: false, error: 'Ação de publicação inválida.' };
	}
	const { action } = parsed.data;
	const giftId = giftIdParsed.data;
	const eventId = getEventId();
	const target = action === 'archive' ? 'archived' : 'published';
	const reason = action === 'restore' ? parsed.data.reason : undefined;
	const result = await setGiftPublication(eventId, giftId, target, sessionUid, reason);
	if (!result.success) {
		return { success: false, error: result.error ?? 'Não foi possível alterar a publicação.' };
	}
	revalidatePath('/admin/presentes');
	revalidatePath(`/admin/presentes/${giftId}`);
	return { success: true, data: { giftId } };
}