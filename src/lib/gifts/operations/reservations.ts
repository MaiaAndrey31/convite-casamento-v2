/**
 * Operações transacionais de RESERVA (bloco 04.4)
 *
 * createReservation / cancelReservation / convertReservation.
 * Identidade do convidado resolvida no servidor (guest-identity.ts);
 * eventId/invitationId NUNCA vêm do navegador. Toda operação:
 * feature-gate → transação (gift como contenção, D1) → auditoria fora.
 */

import { isReservationValid } from '@/lib/gifts/availability';
import { GiftDomainErrorCodes, giftError } from '@/lib/gifts/errors';
import { requireGiftRegistryEnabled } from '@/lib/gifts/feature-gate';
import { buildIdempotencySignature, buildOperationDocumentId } from '@/lib/gifts/idempotency';
import { assertReservationTransition } from '@/lib/gifts/state-machine';
import { fromReservationDoc } from '@/lib/gifts/mappers';
import type { OpResult } from './result';
import { mapOpError } from './result';
import {
	bumpGiftVersion,
	getAdminDb,
	purchasesCol,
	reservationsCol,
	txAvailability,
	txGetGift,
} from './tx-helpers';
import { Timestamp } from 'firebase-admin/firestore';

export interface GuestContext {
	eventId: string;
	invitationId: string;
}

/**
 * Cria reserva com idempotência reforçada: id determinístico
 * sha256(evento|convite|op|parâmetros). Mesma chave + mesmos parâmetros →
 * replay; mesma chave + parâmetros diferentes → IDEMPOTENCY_CONFLICT
 * (detectado pela consulta das reservas próprias do gift); uma reserva
 * ativa por convite+gift (mesmo com chave diferente) → RESERVATION_CONFLICT.
 */
export async function createReservation(
	ctx: GuestContext,
	input: { giftId: string; quantity: number; idempotencyKey: string },
): Promise<OpResult<{ reservationId: string }>> {
	try {
		const settings = await requireGiftRegistryEnabled(ctx.eventId);
		if (!settings.reservationEnabled) {
			giftError(GiftDomainErrorCodes.FEATURE_DISABLED, 'Reservas estão desabilitadas para este evento.');
		}

		const signature = buildIdempotencySignature({
			eventId: ctx.eventId, actorId: ctx.invitationId, operation: 'reserve',
			params: { giftId: input.giftId, quantity: input.quantity, idempotencyKey: input.idempotencyKey },
		});
		const docId = await buildOperationDocumentId(signature);
		const db = await getAdminDb();
		const resCol = await reservationsCol(ctx.eventId);

		const reservationId = await db.runTransaction(async (tx) => {
			const { ref: giftRef, gift } = await txGetGift(tx, ctx.eventId, input.giftId);
			if (gift.publicationStatus !== 'published') {
				giftError(GiftDomainErrorCodes.GIFT_NOT_PUBLISHED, 'Este presente não está publicado.');
			}

			const resRef = resCol.doc(docId);
			const replay = await tx.get(resRef);
			if (replay.exists) return replay.id; // replay idempotente

			const now = new Date();
			const ownSnap = await tx.get(
				resCol.where('invitationId', '==', ctx.invitationId).where('giftId', '==', input.giftId),
			);
			for (const d of ownSnap.docs) {
				const r = fromReservationDoc(d.id, d.data() as Record<string, unknown>);
				if (r.idempotencyKey === input.idempotencyKey && r.id !== docId) {
					giftError(GiftDomainErrorCodes.IDEMPOTENCY_CONFLICT, 'Chave de idempotência já usada com outros parâmetros.');
				}
				if (r.status === 'active' && isReservationValid(r.expiresAt, now)) {
					giftError(GiftDomainErrorCodes.RESERVATION_CONFLICT, 'Você já possui uma reserva ativa para este presente.');
				}
			}

			const { availability } = await txAvailability(tx, gift, ctx.eventId, input.giftId, now);
			if (availability.remaining < input.quantity) {
				giftError(GiftDomainErrorCodes.AVAILABILITY_EXHAUSTED, 'Disponibilidade insuficiente para esta reserva.');
			}

			const nowTs = Timestamp.now();
			await tx.set(resRef, {
				eventId: ctx.eventId,
				giftId: input.giftId,
				invitationId: ctx.invitationId,
				quantity: input.quantity,
				status: 'active',
				createdAt: nowTs,
				expiresAt: Timestamp.fromDate(new Date(nowTs.toMillis() + settings.reservationDurationMinutes * 60_000)),
				updatedAt: nowTs,
				idempotencyKey: input.idempotencyKey,
			});
			await bumpGiftVersion(tx, giftRef, nowTs);
			return resRef.id;
		});

		await import('@/lib/repositories/gift-audit.repository').then(({ writeGiftAudit }) =>
			writeGiftAudit(ctx.eventId, {
				action: 'gift.reservation.created',
				actorId: ctx.invitationId,
				targetId: reservationId,
				targetType: 'reservation',
				operationId: docId,
				metadata: { giftId: input.giftId, quantity: input.quantity },
			}),
		);
		return { success: true, data: { reservationId } };
	} catch (e) {
		return mapOpError(e);
	}
}

/**
 * Cancela a reserva ativa do convidado para o gift. Re-execução é no-op
 * idempotente (sem reservas ativas → success sem efeito). Reserva
 * convertida/expirada/cancelada NÃO é tocada.
 */
export async function cancelReservation(
	ctx: GuestContext,
	input: { giftId: string; idempotencyKey: string },
): Promise<OpResult<{ cancelled: boolean }>> {
	try {
		await requireGiftRegistryEnabled(ctx.eventId);
		const db = await getAdminDb();
		const resCol = await reservationsCol(ctx.eventId);

		const cancelled = await db.runTransaction(async (tx) => {
			const { ref: giftRef } = await txGetGift(tx, ctx.eventId, input.giftId);
			const snap = await tx.get(
				resCol.where('invitationId', '==', ctx.invitationId)
					.where('giftId', '==', input.giftId)
					.where('status', '==', 'active'),
			);
			if (snap.empty) return false; // no-op idempotente (replay/cancelado antes)

			const r = fromReservationDoc(snap.docs[0]!.id, snap.docs[0]!.data() as Record<string, unknown>);
			assertReservationTransition(r.status, 'cancelled', 'transaction');
			const nowTs = Timestamp.now();
			await tx.update(snap.docs[0]!.ref, { status: 'cancelled', cancelledAt: nowTs, updatedAt: nowTs });
			await bumpGiftVersion(tx, giftRef, nowTs);
			return true;
		});

		if (cancelled) {
			const { writeGiftAudit } = await import('@/lib/repositories/gift-audit.repository');
			await writeGiftAudit(ctx.eventId, {
				action: 'gift.reservation.cancelled',
				actorId: ctx.invitationId,
				targetId: input.giftId,
				targetType: 'reservation',
				operationId: `cancel:${ctx.invitationId}:${input.giftId}:${input.idempotencyKey}`,
			});
		}
		return { success: true, data: { cancelled } };
	} catch (e) {
		return mapOpError(e);
	}
}

/**
 * Converte reserva ativa em compra declarada — atômica: a unidade sai de
 * reserva e entra como compra no MESMO commit (nunca contada duas vezes).
 * Reserva expirada → RESERVATION_EXPIRED (não reativa silenciosamente).
 * Reserva de terceiro → UNAUTHORIZED.
 */
export async function convertReservation(
	ctx: GuestContext,
	input: { giftId: string; reservationId: string; reportedProductUrl?: string; notes?: string; idempotencyKey: string },
): Promise<OpResult<{ purchaseId: string }>> {
	try {
		const settings = await requireGiftRegistryEnabled(ctx.eventId);
		if (!settings.reservationEnabled) {
			giftError(GiftDomainErrorCodes.FEATURE_DISABLED, 'Reservas estão desabilitadas para este evento.');
		}

		const signature = buildIdempotencySignature({
			eventId: ctx.eventId, actorId: ctx.invitationId, operation: 'convert',
			params: { giftId: input.giftId, reservationId: input.reservationId, idempotencyKey: input.idempotencyKey },
		});
		const purchaseDocId = await buildOperationDocumentId(signature);
		const db = await getAdminDb();

		const purchaseId = await db.runTransaction(async (tx) => {
			const { ref: giftRef, gift } = await txGetGift(tx, ctx.eventId, input.giftId);
			const resCol = await reservationsCol(ctx.eventId);
			const buyCol = await purchasesCol(ctx.eventId);

			const purchaseRef = buyCol.doc(purchaseDocId);
			const replay = await tx.get(purchaseRef);
			if (replay.exists) return replay.id;

			const now = new Date();
			const resRef = resCol.doc(input.reservationId);
			const resSnap = await tx.get(resRef);
			if (!resSnap.exists) giftError(GiftDomainErrorCodes.RESERVATION_NOT_FOUND, 'Reserva não encontrada.');
			const r = fromReservationDoc(resSnap.id, resSnap.data() as Record<string, unknown>);
			if (r.invitationId !== ctx.invitationId) {
				giftError(GiftDomainErrorCodes.UNAUTHORIZED, 'Esta reserva não pertence a você.');
			}
			if (r.giftId !== input.giftId) {
				giftError(GiftDomainErrorCodes.INVALID_INPUT, 'Reserva não corresponde ao presente informado.');
			}
			if (r.status !== 'active') {
				giftError(GiftDomainErrorCodes.INVALID_TRANSITION, `Reserva já está em estado '${r.status}' e não pode ser convertida.`);
			}
			if (!isReservationValid(r.expiresAt, now)) {
				giftError(GiftDomainErrorCodes.RESERVATION_EXPIRED, 'Sua reserva expirou. Informe a compra diretamente.');
			}

			const { validPurchases } = await txAvailability(tx, gift, ctx.eventId, input.giftId, now);
			if (validPurchases + r.quantity > gift.desiredQuantity) {
				giftError(GiftDomainErrorCodes.AVAILABILITY_EXHAUSTED, 'Compromissos excedem a quantidade desejada.');
			}

			const nowTs = Timestamp.now();
			await tx.set(purchaseRef, {
				eventId: ctx.eventId,
				giftId: input.giftId,
				reservationId: input.reservationId,
				invitationId: ctx.invitationId,
				quantity: r.quantity,
				reportedProductUrl: input.reportedProductUrl ?? gift.productUrl,
				productMatchStatus: 'unverified',
				status: 'reported',
				notes: input.notes,
				createdAt: nowTs,
				updatedAt: nowTs,
				idempotencyKey: input.idempotencyKey,
				source: 'guest',
			});
			await tx.update(resRef, { status: 'converted', convertedAt: nowTs, updatedAt: nowTs });
			await bumpGiftVersion(tx, giftRef, nowTs);
			return purchaseRef.id;
		});

		const { writeGiftAudit } = await import('@/lib/repositories/gift-audit.repository');
		await writeGiftAudit(ctx.eventId, {
			action: 'gift.reservation.converted',
			actorId: ctx.invitationId,
			targetId: purchaseId,
			targetType: 'purchase',
			operationId: purchaseDocId,
			metadata: { giftId: input.giftId, reservationId: input.reservationId },
		});
		return { success: true, data: { purchaseId } };
	} catch (e) {
		return mapOpError(e);
	}
}