/**
 * Helpers transacionais — Lista de Presentes (bloco 04.4)
 *
 * Todas as operações que alteram disponibilidade usam o PRÓPRIO documento
 * do presente como ponto de contenção (decisão D1): leem giftRef dentro da
 * transação e bumpam `version` via FieldValue.increment(1). Transações
 * concorrentes sobre o MESMO gift conflitam → o Firestore reexecuta o
 * callback, que reavalia disponibilidade com dados atualizados. Presentes
 * diferentes não contendem entre si.
 *
 * Leituras transacionais SEMPRE antes das escritas (exigência Firestore).
 * Nenhum efeito colateral externo dentro do callback (auditoria/revalidação
 * acontecem depois, fora da transação).
 */

import { GIFT_COLLECTIONS } from '@/lib/gifts/collections';
import { isReservationValid, computeAvailability, VALID_PURCHASE_STATUSES } from '@/lib/gifts/availability';
import { fromGiftDoc, fromReservationDoc } from '@/lib/gifts/mappers';
import { FieldValue } from 'firebase-admin/firestore';
import type { Gift, GiftReservation } from '@/lib/gifts/types';

export type FirestoreTransaction = import('firebase-admin/firestore').Transaction;

export async function getAdminDb() {
	const { adminDb } = await import('@/lib/firebase/admin');
	return adminDb;
}

function subCol(db: Awaited<ReturnType<typeof getAdminDb>>, eventId: string, name: string) {
	return db.collection(GIFT_COLLECTIONS.events).doc(eventId).collection(name);
}

/** Contenção D1: o documento do gift é lido primeiro em toda transação. */
export async function txGetGift(tx: FirestoreTransaction, eventId: string, giftId: string) {
	const db = await getAdminDb();
	const ref = subCol(db, eventId, GIFT_COLLECTIONS.gifts).doc(giftId);
	const snap = await tx.get(ref);
	if (!snap.exists) throw new Error('GIFT_NOT_FOUND');
	const gift = fromGiftDoc(snap.id, snap.data() as Record<string, unknown>);
	return { ref, gift };
}

export function reservationsCol(eventId: string) {
	return import('@/lib/firebase/admin').then(({ adminDb }) =>
		subCol(adminDb, eventId, GIFT_COLLECTIONS.reservations),
	);
}

export function purchasesCol(eventId: string) {
	return import('@/lib/firebase/admin').then(({ adminDb }) =>
		subCol(adminDb, eventId, GIFT_COLLECTIONS.purchases),
	);
}

/**
 * Reservas ativas do gift DENTRO da transação. O `now` é resolvido em cada
 * tentativa do callback (retry reavalia). Limite exato: expiresAt > now.
 */
export async function txActiveReservations(
	tx: FirestoreTransaction,
	eventId: string,
	giftId: string,
	now: Date,
): Promise<GiftReservation[]> {
	const col = await reservationsCol(eventId);
	const snap = await tx.get(
		col.where('giftId', '==', giftId).where('status', '==', 'active').orderBy('expiresAt', 'asc'),
	);
	return snap.docs
		.map((d) => fromReservationDoc(d.id, d.data() as Record<string, unknown>))
		.filter((r) => isReservationValid(r.expiresAt, now));
}

/** Compras válidas (reported/acknowledged/received) DENTRO da transação. */
export async function txValidPurchasesQuantity(
	tx: FirestoreTransaction,
	eventId: string,
	giftId: string,
): Promise<number> {
	const col = await purchasesCol(eventId);
	const snap = await tx.get(col.where('giftId', '==', giftId).where('status', 'in', [...VALID_PURCHASE_STATUSES]));
	let total = 0;
	for (const d of snap.docs) {
		const data = d.data() as Record<string, unknown>;
		if (typeof data.quantity === 'number') total += data.quantity;
	}
	return total;
}

/** Snapshot de disponibilidade dentro de uma transação (fonte única: availability.ts). */
export async function txAvailability(
	tx: FirestoreTransaction,
	gift: Gift,
	eventId: string,
	giftId: string,
	now: Date,
) {
	const activeReservations = await txActiveReservations(tx, eventId, giftId, now);
	const validPurchases = await txValidPurchasesQuantity(tx, eventId, giftId);
	const availability = computeAvailability({
		desiredQuantity: gift.desiredQuantity,
		validPurchases,
		activeReservations: activeReservations.reduce((acc, r) => acc + r.quantity, 0),
		now,
	});
	return { availability, activeReservations, validPurchases };
}

/** D1: bump monotônico do version + updatedAt (sempre DENTRO da transação). */
export async function bumpGiftVersion(
	tx: FirestoreTransaction,
	ref: import('firebase-admin/firestore').DocumentReference,
	now: Date | import('firebase-admin/firestore').Timestamp,
) {
	await tx.update(ref, { version: FieldValue.increment(1), updatedAt: now });
}