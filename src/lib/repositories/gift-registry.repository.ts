/**
 * Repositório de Registro de Presentes — consultas de disponibilidade (04.3)
 *
 * CONSULTAS SEMPRE POR PRESENTE (nunca carrega o histórico completo do
 * evento para calcular a disponibilidade de um gift):
 * - reservas ativas do gift: 1 consulta com índice (giftId, status, expiresAt)
 * - quantidade em compras válidas: 1 consulta com índice (giftId, status)
 * - leitura do próprio gift: 1 get
 * Custo por cálculo de disponibilidade: 3 leituras — o mesmo esqueleto é
 * usado dentro das transações do bloco 04.4.
 */

import { GIFT_COLLECTIONS } from '@/lib/gifts/collections';
import {
	isValidPurchaseStatus,
	isReservationValid,
	computeAvailability,
	VALID_PURCHASE_STATUSES,
	type AvailabilityResult,
} from '@/lib/gifts/availability';
import { fromGiftDoc, fromReservationDoc } from '@/lib/gifts/mappers';
import type { Gift, GiftReservation } from '@/lib/gifts/types';

function eventSub(eventId: string, name: string) {
	return import('@/lib/firebase/admin').then(({ adminDb }) =>
		adminDb.collection(GIFT_COLLECTIONS.events).doc(eventId).collection(name),
	);
}

/** Reservas 'active' do gift; expiração é filtrada pela lógica de domínio. */
export async function fetchActiveReservations(
	eventId: string,
	giftId: string,
	now: Date,
): Promise<GiftReservation[]> {
	const col = await eventSub(eventId, GIFT_COLLECTIONS.reservations);
	const snap = await col
		.where('giftId', '==', giftId)
		.where('status', '==', 'active')
		.orderBy('expiresAt', 'asc')
		.get();
	return snap.docs
		.map((d) => fromReservationDoc(d.id, d.data() as Record<string, unknown>))
		.filter((r) => isReservationValid(r.expiresAt, now));
}

/** Soma de quantidades em compras válidas (reported/acknowledged/received). */
export async function fetchValidPurchasesQuantity(eventId: string, giftId: string): Promise<number> {
	const col = await eventSub(eventId, GIFT_COLLECTIONS.purchases);
	const snap = await col
		.where('giftId', '==', giftId)
		.where('status', 'in', [...VALID_PURCHASE_STATUSES])
		.get();
	let total = 0;
	for (const d of snap.docs) {
		const data = d.data() as Record<string, unknown>;
		const qty = typeof data.quantity === 'number' ? data.quantity : 0;
		if (isValidPurchaseStatus(data.status as string)) total += qty;
	}
	return total;
}

export interface GiftAvailabilitySnapshot {
	gift: Gift;
	availability: AvailabilityResult;
	activeReservations: GiftReservation[];
}

/**
 * Snapshot de disponibilidade de UM presente (fonte única do cálculo —
 * availability.ts). Lança PERSISTENCE_INCONSISTENCY se os dados persistidos
 * forem inconsistentes (não "clamp").
 */
export async function getGiftAvailability(
	eventId: string,
	giftId: string,
	now: Date = new Date(),
): Promise<GiftAvailabilitySnapshot> {
	const giftCol = await eventSub(eventId, GIFT_COLLECTIONS.gifts);
	const giftDoc = await giftCol.doc(giftId).get();
	if (!giftDoc.exists) throw new Error('GIFT_NOT_FOUND');
	const gift = fromGiftDoc(giftDoc.id, giftDoc.data() as Record<string, unknown>);

	const [activeReservations, validPurchasesQty] = await Promise.all([
		fetchActiveReservations(eventId, giftId, now),
		fetchValidPurchasesQuantity(eventId, giftId),
	]);

	return {
		gift,
		activeReservations,
		availability: computeAvailability({
			desiredQuantity: gift.desiredQuantity,
			validPurchases: validPurchasesQty,
			activeReservations: activeReservations.reduce((acc, r) => acc + r.quantity, 0),
			now,
		}),
	};
}

/** Reservas do próprio convidado (DTO público usa toMyReservationDTO). */
export async function listReservationsByInvitation(
	eventId: string,
	invitationId: string,
): Promise<GiftReservation[]> {
	const col = await eventSub(eventId, GIFT_COLLECTIONS.reservations);
	const snap = await col.where('invitationId', '==', invitationId).get();
	return snap.docs.map((d) => fromReservationDoc(d.id, d.data() as Record<string, unknown>));
}