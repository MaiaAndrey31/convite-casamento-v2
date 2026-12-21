/**
 * Operações transacionais de COMPRA (bloco 04.4)
 *
 * - reportPurchase: compra DECLARADA pelo convidado (direta ou vinculada a
 *   uma reserva EXPIRADA — preserva o vínculo histórico). Nunca verifica
 *   pagamento: é uma declaração do convidado.
 * - adminSetPurchaseStatus: ações administrativas (acknowledge/receive/
 *   cancel). 'cancelled' restaura disponibilidade (a transação bumpa version).
 *
 * Conflito pós-expiração sem disponibilidade (§12): a declaração é
 * persistida como status 'pending_review' — NÃO contabilizada na
 * disponibilidade, rastreável, sem cancelar a compra/reserva de ninguém.
 */

import { isReservationValid } from '@/lib/gifts/availability';
import { GiftDomainErrorCodes, giftError } from '@/lib/gifts/errors';
import { requireGiftRegistryEnabled } from '@/lib/gifts/feature-gate';
import { buildIdempotencySignature, buildOperationDocumentId } from '@/lib/gifts/idempotency';
import { assertPurchaseTransition } from '@/lib/gifts/state-machine';
import { fromReservationDoc } from '@/lib/gifts/mappers';
import type { GiftPurchase } from '@/lib/gifts/types';
import { mapOpError, type OpResult } from './result';
import {
	bumpGiftVersion,
	getAdminDb,
	purchasesCol,
	reservationsCol,
	txAvailability,
	txGetGift,
} from './tx-helpers';
import type { GuestContext } from './reservations';
import { Timestamp } from 'firebase-admin/firestore';

export interface ReportPurchaseInput {
	giftId: string;
	quantity: number;
	reportedProductUrl: string;
	/** Presente quando o convidado volta após a reserva expirar. */
	reservationId?: string;
	notes?: string;
	idempotencyKey: string;
}

export async function reportPurchase(
	ctx: GuestContext,
	input: ReportPurchaseInput,
): Promise<OpResult<{ purchaseId: string; pendingReview: boolean }>> {
	try {
		const settings = await requireGiftRegistryEnabled(ctx.eventId);
		if (!input.reservationId && !settings.allowPurchaseWithoutReservation) {
			giftError(
				GiftDomainErrorCodes.PURCHASE_REQUIRES_RESERVATION,
				'Compra direta está desabilitada; faça uma reserva antes de comprar.',
			);
		}

		const signature = buildIdempotencySignature({
			eventId: ctx.eventId,
			actorId: ctx.invitationId,
			operation: 'purchase',
			params: {
				giftId: input.giftId,
				quantity: input.quantity,
				reportedProductUrl: input.reportedProductUrl,
				reservationId: input.reservationId ?? null,
				idempotencyKey: input.idempotencyKey,
			},
		});
		const docId = await buildOperationDocumentId(signature);
		const db = await getAdminDb();
		const buyCol = await purchasesCol(ctx.eventId);

		const result = await db.runTransaction(async (tx) => {
			const { ref: giftRef, gift } = await txGetGift(tx, ctx.eventId, input.giftId);
			if (gift.publicationStatus !== 'published') {
				giftError(GiftDomainErrorCodes.GIFT_NOT_PUBLISHED, 'Este presente não está mais publicado.');
			}

			// Replay idempotente: mesma chave + mesmos parâmetros → resultado original.
			const replay = await tx.get(buyCol.doc(docId));
			if (replay.exists) {
				const d = replay.data() as Record<string, unknown>;
				return { purchaseId: replay.id, pendingReview: d.status === 'pending_review' };
			}

			const now = new Date();
			let linkedReservationId: string | undefined;

			if (input.reservationId) {
				const resCol = await reservationsCol(ctx.eventId);
				const resSnap = await tx.get(resCol.doc(input.reservationId));
				if (!resSnap.exists) {
					giftError(GiftDomainErrorCodes.RESERVATION_NOT_FOUND, 'Reserva informada não encontrada.');
				}
				const r = fromReservationDoc(resSnap.id, resSnap.data() as Record<string, unknown>);
				if (r.invitationId !== ctx.invitationId) {
					giftError(GiftDomainErrorCodes.UNAUTHORIZED, 'Esta reserva não pertence a você.');
				}
				if (r.giftId !== input.giftId) {
					giftError(GiftDomainErrorCodes.INVALID_INPUT, 'Reserva não corresponde ao presente informado.');
				}
				if (r.status === 'active' && isReservationValid(r.expiresAt, now)) {
					giftError(
						GiftDomainErrorCodes.RESERVATION_CONFLICT,
						'Você possui uma reserva ativa para este presente; use a conversão de reserva.',
					);
				}
				if (r.status === 'converted') {
					giftError(GiftDomainErrorCodes.RESERVATION_CONFLICT, 'Esta reserva já foi convertida em compra.');
				}
				if (r.status === 'expired') {
					// Preserva o vínculo histórico sem reativar a reserva.
					linkedReservationId = r.id;
				}
			}

			const { availability } = await txAvailability(tx, gift, ctx.eventId, input.giftId, now);
			const fits = availability.remaining >= input.quantity;

			if (!fits && !linkedReservationId) {
				// Compra direta sem disponibilidade → erro explícito (não silencia).
				giftError(GiftDomainErrorCodes.AVAILABILITY_EXHAUSTED, 'Disponibilidade insuficiente para registrar esta compra.');
			}

			const nowTs = Timestamp.now();
			const pendingReview = !fits; // somente possível via reserva expirada (conflito)
			const purchaseRef = buyCol.doc(docId);
			await tx.set(purchaseRef, {
				eventId: ctx.eventId,
				giftId: input.giftId,
				reservationId: linkedReservationId,
				invitationId: ctx.invitationId,
				quantity: input.quantity,
				reportedProductUrl: input.reportedProductUrl,
				productMatchStatus: 'unverified',
				status: pendingReview ? 'pending_review' : 'reported',
				notes: input.notes,
				createdAt: nowTs,
				updatedAt: nowTs,
				idempotencyKey: input.idempotencyKey,
				source: 'guest',
			});
			await bumpGiftVersion(tx, giftRef, nowTs);
			return { purchaseId: purchaseRef.id, pendingReview };
		});

		// Auditoria FORA da transação (nunca como efeito colateral de retry).
		const { writeGiftAudit } = await import('@/lib/repositories/gift-audit.repository');
		await writeGiftAudit(ctx.eventId, {
			action: result.pendingReview ? 'gift.purchase.reported_pending_review' : 'gift.purchase.reported',
			actorId: ctx.invitationId,
			targetId: result.purchaseId,
			targetType: 'purchase',
			operationId: docId,
			metadata: { giftId: input.giftId, quantity: input.quantity, reservationId: input.reservationId ?? null },
		});
		return { success: true, data: result };
	} catch (e) {
		return mapOpError(e);
	}
}

/**
 * Ação administrativa sobre uma compra: acknowledged | received | cancelled.
 * Transições validadas pela máquina de estados; justificativa vai para a
 * auditoria. Cancelamento restaura disponibilidade (bump de version).
 * Authorization: a action chamadora deve exigir requireAdminSession().
 */
export async function adminSetPurchaseStatus(
	adminCtx: { eventId: string; actorUid: string },
	input: { purchaseId: string; targetStatus: 'acknowledged' | 'received' | 'cancelled'; reason?: string },
): Promise<OpResult<{ purchaseId: string }>> {
	try {
		await requireGiftRegistryEnabled(adminCtx.eventId);
		const db = await getAdminDb();
		const buyCol = await purchasesCol(adminCtx.eventId);

		const purchaseId = await db.runTransaction(async (tx) => {
			const buySnap = await tx.get(buyCol.doc(input.purchaseId));
			if (!buySnap.exists) giftError(GiftDomainErrorCodes.PURCHASE_NOT_FOUND, 'Compra não encontrada.');
			const pData = buySnap.data() as Record<string, unknown>;
			const giftId = String(pData.giftId ?? '');

			// Contenção D1: trava o gift mesmo quando a ação não muda disponibilidade.
			const { ref: giftRef } = await txGetGift(tx, adminCtx.eventId, giftId);
			assertPurchaseTransition(pData.status as GiftPurchase['status'] | 'pending_review', input.targetStatus);

			const nowTs = Timestamp.now();
			const patch: Record<string, unknown> = { status: input.targetStatus, updatedAt: nowTs };
			if (input.targetStatus === 'acknowledged') patch.acknowledgedAt = nowTs;
			if (input.targetStatus === 'received') patch.receivedAt = nowTs;
			if (input.targetStatus === 'cancelled') patch.cancelledAt = nowTs;
			if (input.reason) patch.notes = pData.notes ? `${String(pData.notes)}\n[admin] ${input.reason}` : `[admin] ${input.reason}`;
			await tx.update(buySnap.ref, patch);
			await bumpGiftVersion(tx, giftRef, nowTs);
			return buySnap.id;
		});

		const { writeGiftAudit } = await import('@/lib/repositories/gift-audit.repository');
		await writeGiftAudit(adminCtx.eventId, {
			action: `gift.purchase.${input.targetStatus}`,
			actorId: adminCtx.actorUid,
			targetId: purchaseId,
			targetType: 'purchase',
			operationId: `admin-status:${input.purchaseId}:${input.targetStatus}`,
			justification: input.reason,
		});
		return { success: true, data: { purchaseId } };
	} catch (e) {
		return mapOpError(e);
	}
}