/**
 * Operações administrativas transacionais (bloco 04.4)
 *
 * - setGiftDesiredQuantity: nunca reduz abaixo do comprometido (I3) —
 *   reservas expiradas NÃO impedem a redução (já são filtradas).
 * - reconcileReservations: única via que grava status 'expired' (decisão
 *   D4 — leitura nunca escreve). Idempotente: reservas já reconciliadas
 *   são ignoradas; bump de version só quando algo muda.
 *
 * Authorization: a action chamadora deve exigir requireAdminSession().
 */

import { canReduceQuantity } from '@/lib/gifts/availability';
import { GiftDomainErrorCodes, giftError } from '@/lib/gifts/errors';
import { requireGiftRegistryEnabled } from '@/lib/gifts/feature-gate';
import { assertReservationTransition } from '@/lib/gifts/state-machine';
import { fromReservationDoc } from '@/lib/gifts/mappers';
import { mapOpError, type OpResult } from './result';
import { bumpGiftVersion, getAdminDb, reservationsCol, txAvailability, txGetGift } from './tx-helpers';
import { Timestamp } from 'firebase-admin/firestore';

export async function setGiftDesiredQuantity(
	adminCtx: { eventId: string; actorUid: string },
	input: { giftId: string; newQuantity: number; reason?: string },
): Promise<OpResult<{ giftId: string }>> {
	try {
		if (!Number.isInteger(input.newQuantity) || input.newQuantity < 1 || input.newQuantity > 99) {
			giftError(GiftDomainErrorCodes.INVALID_INPUT, 'Quantidade deve ser um inteiro entre 1 e 99.');
		}
		await requireGiftRegistryEnabled(adminCtx.eventId);
		const db = await getAdminDb();

		await db.runTransaction(async (tx) => {
			const { ref: giftRef, gift } = await txGetGift(tx, adminCtx.eventId, input.giftId);
			const now = new Date();
			const { availability, activeReservations, validPurchases } = await txAvailability(tx, gift, adminCtx.eventId, input.giftId, now);
			const reservedQty = activeReservations.reduce((acc, r) => acc + r.quantity, 0);

			if (!canReduceQuantity(gift.desiredQuantity, input.newQuantity, validPurchases, reservedQty)) {
				giftError(
					GiftDomainErrorCodes.QUANTITY_BELOW_COMMITTED,
					`Quantidade comprometida é ${availability.committed} (compras + reservas ativas); não é possível reduzir para ${input.newQuantity}. Resolva os compromissos antes.`,
					{ committed: availability.committed, current: gift.desiredQuantity, requested: input.newQuantity },
				);
			}

			const nowTs = Timestamp.now();
			await tx.update(giftRef, { desiredQuantity: input.newQuantity, updatedAt: nowTs });
			await bumpGiftVersion(tx, giftRef, nowTs);
		});

		const { writeGiftAudit } = await import('@/lib/repositories/gift-audit.repository');
		await writeGiftAudit(adminCtx.eventId, {
			action: 'gift.quantity.changed',
			actorId: adminCtx.actorUid,
			targetId: input.giftId,
			targetType: 'gift',
			operationId: `quantity:${input.giftId}:${input.newQuantity}`,
			metadata: { newQuantity: input.newQuantity },
			justification: input.reason,
		});
		return { success: true, data: { giftId: input.giftId } };
	} catch (e) {
		return mapOpError(e);
	}
}

/**
 * Reconciliação explícita: marca 'expired' as reservas ativas vencidas do
 * gift. NÃO cancela compromissos de outros convidados nem apaga histórico.
 */
export async function reconcileReservations(
	adminCtx: { eventId: string; actorUid: string },
	input: { giftId: string },
): Promise<OpResult<{ expiredCount: number }>> {
	try {
		await requireGiftRegistryEnabled(adminCtx.eventId);
		const db = await getAdminDb();
		const resCol = await reservationsCol(adminCtx.eventId);

		const expiredCount = await db.runTransaction(async (tx) => {
			const { ref: giftRef } = await txGetGift(tx, adminCtx.eventId, input.giftId);
			const now = new Date();
			const snap = await tx.get(
				resCol.where('giftId', '==', input.giftId).where('status', '==', 'active').orderBy('expiresAt', 'asc'),
			);

			let count = 0;
			let changed = false;
			for (const d of snap.docs) {
				const r = fromReservationDoc(d.id, d.data() as Record<string, unknown>);
				if (r.expiresAt.getTime() > now.getTime()) break; // ordenado: o resto ainda é válido
				assertReservationTransition(r.status, 'expired', 'reconciliation');
				const nowTs = Timestamp.now();
				await tx.update(d.ref, { status: 'expired', updatedAt: nowTs });
				count++;
				changed = true;
			}
			if (changed) await bumpGiftVersion(tx, giftRef, Timestamp.now());
			return count;
		});

		if (expiredCount > 0) {
			const { writeGiftAudit } = await import('@/lib/repositories/gift-audit.repository');
			await writeGiftAudit(adminCtx.eventId, {
				action: 'gift.reservations.reconciled',
				actorId: adminCtx.actorUid,
				targetId: input.giftId,
				targetType: 'gift',
				operationId: `reconcile:${input.giftId}:${expiredCount}`,
				metadata: { expiredCount },
			});
		}
		return { success: true, data: { expiredCount } };
	} catch (e) {
		return mapOpError(e);
	}
}