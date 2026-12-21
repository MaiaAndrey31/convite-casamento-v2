'use server';

/**
 * Server Actions — Reservas, Compras e Revisões (ETAPA 06.5)
 *
 * Thin wrappers sobre as operações transacionais da ETAPA 04 (nunca
 * duplicam lógica):
 * - setPurchaseStatusAction → adminSetPurchaseStatus (máquina de estados
 *   + auditoria; pending_review nunca vai direto para 'received');
 * - reconcileGiftReservationsAction → reconcileReservations (única via
 *   que grava 'expired'; idempotente por presente).
 *
 * SEGURANÇA: requireAdminSession() em ambas. Leituras NUNCA escrevem:
 * a reconciliação é uma ação explícita do administrador.
 */

import { z } from 'zod';
import { requireAdminSession } from '@/lib/auth/admin-session';
import { getEventId } from '@/lib/firebase/event-id';
import { adminSetPurchaseStatus } from '@/lib/gifts/operations/purchases';
import { reconcileReservations } from '@/lib/gifts/operations/admin';
import { revalidatePath } from 'next/cache';
import type { ApiResponse } from '@/types';

const TARGET_STATUSES = ['acknowledged', 'received', 'cancelled'] as const;

export async function setPurchaseStatusAction(
	formData: Record<string, unknown>,
): Promise<ApiResponse<{ purchaseId: string }>> {
	let uid: string;
	try {
		uid = (await requireAdminSession()).uid;
	} catch {
		return { success: false, error: 'Sessão administrativa inválida ou expirada. Faça login novamente.' };
	}

	const purchaseId = z.string().min(1).max(64).safeParse(formData.purchaseId);
	const target = z.enum(TARGET_STATUSES).safeParse(formData.targetStatus);
	const reason = z.string().trim().max(500).optional().safeParse(formData.reason ?? undefined);
	if (!purchaseId.success || !target.success) {
		return { success: false, error: 'Compra ou ação inválida.' };
	}

	const result = await adminSetPurchaseStatus(
		{ eventId: getEventId(), actorUid: uid },
		{ purchaseId: purchaseId.data, targetStatus: target.data, reason: reason.success ? reason.data : undefined },
	);
	if (!result.success) {
		return { success: false, error: result.error ?? 'Não foi possível alterar a declaração.' };
	}
	revalidatePath('/admin/presentes/compras');
	revalidatePath('/admin/presentes/revisoes');
	revalidatePath('/admin/presentes');
	return { success: true, data: { purchaseId: purchaseId.data } };
}

export async function reconcileGiftReservationsAction(
	formData: Record<string, unknown>,
): Promise<ApiResponse<{ expiredCount: number }>> {
	let uid: string;
	try {
		uid = (await requireAdminSession()).uid;
	} catch {
		return { success: false, error: 'Sessão administrativa inválida ou expirada. Faça login novamente.' };
	}

	const giftId = z.string().min(1).max(64).safeParse(formData.giftId);
	if (!giftId.success) {
		return { success: false, error: 'Presente inválido.' };
	}

	const result = await reconcileReservations({ eventId: getEventId(), actorUid: uid }, { giftId: giftId.data });
	if (!result.success) {
		return { success: false, error: result.error ?? 'Não foi possível reconciliar as reservas.' };
	}
	revalidatePath('/admin/presentes/reservas');
	revalidatePath('/admin/presentes');
	return { success: true, data: { expiredCount: result.data?.expiredCount ?? 0 } };
}