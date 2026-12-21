'use server';

/**
 * Server Actions — Fluxo público de presentes (ETAPA 08.2–08.5)
 *
 * Identidade SEMPRE resolvida no servidor via token (hash → convite).
 * O cliente nunca envia eventId, invitationId, status final nem
 * expiresAt. Disponibilidade é recalculada em transação nas operações
 * de escrita (createReservation / reportPurchase / convertReservation).
 */

import { getEventId } from '@/lib/firebase/event-id';
import { resolveGuestIdentity } from '@/lib/gifts/guest-identity';
import {
	guestCancelReservationSchema,
	guestConvertReservationSchema,
	guestGiftStateSchema,
	guestReportPurchaseSchema,
	guestReservationSchema,
} from '@/lib/gifts/schemas-guest';
import { createReservation, cancelReservation, convertReservation } from '@/lib/gifts/operations/reservations';
import { reportPurchase } from '@/lib/gifts/operations/purchases';
import { getMyGiftState } from '@/lib/repositories/gift-guest.repository';
import type { ApiResponse } from '@/types';

function fail(error: string): ApiResponse<never> {
	return { success: false, error };
}

export async function getMyGiftStateAction(token: string, giftId: string): Promise<ApiResponse<unknown>> {
	try {
		const identity = await resolveGuestIdentity(token);
		const parsed = guestGiftStateSchema.safeParse({ giftId });
		if (!parsed.success) return fail('Presente inválido.');
		const state = await getMyGiftState(getEventId(), identity.invitationId, parsed.data.giftId);
		if (!state) return fail('Presente indisponível no momento.');
		return { success: true, data: state };
	} catch (e) {
		return fail(e instanceof Error ? e.message : 'Não foi possível carregar seu presente.');
	}
}

export async function createGuestReservationAction(
	token: string,
	input: { giftId: string; quantity: number; idempotencyKey: string },
): Promise<ApiResponse<unknown>> {
	try {
		const identity = await resolveGuestIdentity(token);
		const parsed = guestReservationSchema.safeParse(input);
		if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Dados inválidos.');
		const result = await createReservation(
			{ eventId: getEventId(), invitationId: identity.invitationId },
			parsed.data,
		);
		if (!result.success) return fail(result.error ?? 'Não foi possível reservar.');
		const state = await getMyGiftState(getEventId(), identity.invitationId, parsed.data.giftId);
		return { success: true, data: state ?? { reservationId: result.data?.reservationId } };
	} catch (e) {
		return fail(e instanceof Error ? e.message : 'Erro inesperado ao reservar.');
	}
}

export async function cancelGuestReservationAction(
	token: string,
	input: { giftId: string; idempotencyKey: string },
): Promise<ApiResponse<unknown>> {
	try {
		const identity = await resolveGuestIdentity(token);
		const parsed = guestCancelReservationSchema.safeParse(input);
		if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Dados inválidos.');
		const result = await cancelReservation(
			{ eventId: getEventId(), invitationId: identity.invitationId },
			parsed.data,
		);
		if (!result.success) return fail(result.error ?? 'Não foi possível cancelar.');
		const state = await getMyGiftState(getEventId(), identity.invitationId, parsed.data.giftId);
		return { success: true, data: state ?? { cancelled: result.data?.cancelled } };
	} catch (e) {
		return fail(e instanceof Error ? e.message : 'Erro inesperado ao cancelar.');
	}
}

export async function reportGuestPurchaseAction(
	token: string,
	input: {
		giftId: string;
		quantity: number;
		reportedProductUrl: string;
		reservationId?: string;
		notes?: string;
		idempotencyKey: string;
	},
): Promise<ApiResponse<unknown>> {
	try {
		const identity = await resolveGuestIdentity(token);
		const parsed = guestReportPurchaseSchema.safeParse(input);
		if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Dados inválidos.');
		const result = await reportPurchase(
			{ eventId: getEventId(), invitationId: identity.invitationId },
			parsed.data,
		);
		if (!result.success) return fail(result.error ?? 'Não foi possível registrar a compra.');
		const state = await getMyGiftState(getEventId(), identity.invitationId, parsed.data.giftId);
		return { success: true, data: state ?? { purchaseId: result.data?.purchaseId, pendingReview: result.data?.pendingReview } };
	} catch (e) {
		return fail(e instanceof Error ? e.message : 'Erro inesperado ao registrar a compra.');
	}
}

export async function convertGuestReservationAction(
	token: string,
	input: {
		giftId: string;
		reservationId: string;
		reportedProductUrl?: string;
		notes?: string;
		idempotencyKey: string;
	},
): Promise<ApiResponse<unknown>> {
	try {
		const identity = await resolveGuestIdentity(token);
		const parsed = guestConvertReservationSchema.safeParse(input);
		if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Dados inválidos.');
		const result = await convertReservation(
			{ eventId: getEventId(), invitationId: identity.invitationId },
			parsed.data,
		);
		if (!result.success) return fail(result.error ?? 'Não foi possível confirmar a compra.');
		const state = await getMyGiftState(getEventId(), identity.invitationId, parsed.data.giftId);
		return { success: true, data: state ?? { purchaseId: result.data?.purchaseId } };
	} catch (e) {
		return fail(e instanceof Error ? e.message : 'Erro inesperado ao confirmar a compra.');
	}
}
