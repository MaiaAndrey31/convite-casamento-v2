/**
 * Cenários funcionais (não-concorrentes) — Lista de Presentes (bloco 04.4b)
 *
 * Idempotência (replay/conflito), reservas duplicadas, compra pós-expiração
 * (vínculo histórico + pending_review), reserva de terceiro, conversão,
 * evento sem settings e feature desabilitada. Emulador real, dados isolados.
 */

import { describe, expect, it } from 'vitest';
import { makeTestEvent, makeTestGift, guestCtx, uuid, listReservations, listPurchases, forceExpire } from './integration-helpers';
import { createReservation, cancelReservation, convertReservation } from './reservations';
import { reportPurchase } from './purchases';
import { reconcileReservations } from './admin';

describe('Idempotência — replay e conflito', () => {
	it('mesma chave + mesmos parâmetros: replay devolve a MESMA reserva (sem doc extra)', async () => {
		const eventId = await makeTestEvent();
		const giftId = await makeTestGift(eventId, { desiredQuantity: 3 });
		const ctx = guestCtx(eventId, 'inv-idem');
		const key = uuid();

		const r1 = await createReservation(ctx, { giftId, quantity: 1, idempotencyKey: key });
		const r2 = await createReservation(ctx, { giftId, quantity: 1, idempotencyKey: key });
		expect(r1.success).toBe(true);
		expect(r2.success).toBe(true);
		expect(r2.data!.reservationId).toBe(r1.data!.reservationId);
		expect(await listReservations(eventId, giftId)).toHaveLength(1);
	});

	it('mesma chave + parâmetros diferentes: IDEMPOTENCY_CONFLICT', async () => {
		const eventId = await makeTestEvent();
		const giftId = await makeTestGift(eventId, { desiredQuantity: 3 });
		const ctx = guestCtx(eventId, 'inv-conf');
		const key = uuid();

		await createReservation(ctx, { giftId, quantity: 1, idempotencyKey: key });
		const r2 = await createReservation(ctx, { giftId, quantity: 2, idempotencyKey: key });
		expect(r2.success).toBe(false);
		expect(r2.errorCode).toBe('IDEMPOTENCY_CONFLICT');
	});

	it('convidado com reserva ativa tenta segunda reserva: RESERVATION_CONFLICT', async () => {
		const eventId = await makeTestEvent();
		const giftId = await makeTestGift(eventId, { desiredQuantity: 3 });
		const ctx = guestCtx(eventId, 'inv-dup');

		await createReservation(ctx, { giftId, quantity: 1, idempotencyKey: uuid() });
		const r2 = await createReservation(ctx, { giftId, quantity: 1, idempotencyKey: uuid() });
		expect(r2.success).toBe(false);
		expect(r2.errorCode).toBe('RESERVATION_CONFLICT');
	});
});

describe('Compra pós-expiração', () => {
	it('reserva reconciliada como expirada + disponibilidade livre: compra vinculada (reserva nunca reativada)', async () => {
		const eventId = await makeTestEvent();
		const giftId = await makeTestGift(eventId, { desiredQuantity: 1 });
		const ctx = guestCtx(eventId, 'inv-post');

		const res = await createReservation(ctx, { giftId, quantity: 1, idempotencyKey: uuid() });
		await forceExpire(eventId, res.data!.reservationId);
		await reconcileReservations({ eventId, actorUid: 'admin-post' }, { giftId });
		const buy = await reportPurchase(ctx, {
			giftId, quantity: 1, reportedProductUrl: 'https://loja-ficticia.example/produto/1',
			reservationId: res.data!.reservationId, idempotencyKey: uuid(),
		});

		expect(buy.success).toBe(true);
		expect(buy.data!.pendingReview).toBe(false);
		const purchases = await listPurchases(eventId, giftId);
		expect(purchases[0]!.reservationId).toBe(res.data!.reservationId);
		expect(purchases[0]!.status).toBe('reported');
		expect((await listReservations(eventId, giftId))[0]!.status).toBe('expired');
	});

	it('reserva expirada SEM disponibilidade: pending_review, reserva alheia intacta', async () => {
		const eventId = await makeTestEvent();
		const giftId = await makeTestGift(eventId, { desiredQuantity: 1 });
		const a = guestCtx(eventId, 'inv-pend-a');
		const b = guestCtx(eventId, 'inv-pend-b');

		const resA = await createReservation(a, { giftId, quantity: 1, idempotencyKey: uuid() });
		await forceExpire(eventId, resA.data!.reservationId);
		await reconcileReservations({ eventId, actorUid: 'admin-pend' }, { giftId });
		const resB = await createReservation(b, { giftId, quantity: 1, idempotencyKey: uuid() });
		expect(resB.success).toBe(true);

		const buy = await reportPurchase(a, {
			giftId, quantity: 1, reportedProductUrl: 'https://loja-ficticia.example/produto/1',
			reservationId: resA.data!.reservationId, idempotencyKey: uuid(),
		});

		expect(buy.success).toBe(true);
		expect(buy.data!.pendingReview).toBe(true);
		expect((await listPurchases(eventId, giftId))[0]!.status).toBe('pending_review');
		expect((await listReservations(eventId, giftId)).find((r) => r.id === resB.data!.reservationId)!.status).toBe('active');
	});
});

describe('Isolamento entre eventos e convidados', () => {
	it('presente de outro evento: GIFT_NOT_FOUND (não vaza entre eventos)', async () => {
		const e1 = await makeTestEvent();
		const e2 = await makeTestEvent();
		const giftId = await makeTestGift(e1, { desiredQuantity: 1 });

		const r = await createReservation(guestCtx(e2, 'inv-cross'), { giftId, quantity: 1, idempotencyKey: uuid() });
		expect(r.success).toBe(false);
		expect(r.errorCode).toBe('GIFT_NOT_FOUND');
	});

	it('convidado B não converte nem reporta pela reserva de A: UNAUTHORIZED', async () => {
		const eventId = await makeTestEvent();
		const giftId = await makeTestGift(eventId, { desiredQuantity: 2 });
		const a = guestCtx(eventId, 'inv-own-a');
		const b = guestCtx(eventId, 'inv-own-b');

		const res = await createReservation(a, { giftId, quantity: 1, idempotencyKey: uuid() });
		const conv = await convertReservation(b, { giftId, reservationId: res.data!.reservationId, idempotencyKey: uuid() });
		const buy = await reportPurchase(b, {
			giftId, quantity: 1, reportedProductUrl: 'https://loja-ficticia.example/produto/1',
			reservationId: res.data!.reservationId, idempotencyKey: uuid(),
		});

		expect(conv.errorCode).toBe('UNAUTHORIZED');
		expect(buy.errorCode).toBe('UNAUTHORIZED');
		expect(await listPurchases(eventId, giftId)).toHaveLength(0);
	});
});

describe('Conversão de reserva', () => {
	it('converter: unidade sai de reserva e entra como compra no MESMO commit; replay devolve a MESMA compra', async () => {
		const eventId = await makeTestEvent();
		const giftId = await makeTestGift(eventId, { desiredQuantity: 2 });
		const ctx = guestCtx(eventId, 'inv-conv');

		const res = await createReservation(ctx, { giftId, quantity: 1, idempotencyKey: uuid() });
		const key = uuid();
		const c1 = await convertReservation(ctx, { giftId, reservationId: res.data!.reservationId, idempotencyKey: key });
		const c2 = await convertReservation(ctx, { giftId, reservationId: res.data!.reservationId, idempotencyKey: key });

		expect(c1.success).toBe(true);
		expect(c2.data!.purchaseId).toBe(c1.data!.purchaseId);
		const purchases = await listPurchases(eventId, giftId);
		expect(purchases).toHaveLength(1);
		expect(purchases[0]!.status).toBe('reported');
		expect((await listReservations(eventId, giftId))[0]!.status).toBe('converted');
	});

	it('converter reserva expirada: RESERVATION_EXPIRED (não reativa silenciosamente)', async () => {
		const eventId = await makeTestEvent();
		const giftId = await makeTestGift(eventId, { desiredQuantity: 1 });
		const ctx = guestCtx(eventId, 'inv-conv-exp');

		const res = await createReservation(ctx, { giftId, quantity: 1, idempotencyKey: uuid() });
		await forceExpire(eventId, res.data!.reservationId);
		const c = await convertReservation(ctx, { giftId, reservationId: res.data!.reservationId, idempotencyKey: uuid() });
		expect(c.success).toBe(false);
		expect(c.errorCode).toBe('RESERVATION_EXPIRED');
	});
});

describe('Feature gate', () => {
	it('evento com giftRegistry desabilitado: FEATURE_DISABLED em reserva', async () => {
		const eventId = await makeTestEvent({ enabled: false });
		const giftId = await makeTestGift(eventId, { desiredQuantity: 1 });
		const r = await createReservation(guestCtx(eventId, 'inv-off'), { giftId, quantity: 1, idempotencyKey: uuid() });
		expect(r.errorCode).toBe('FEATURE_DISABLED');
	});

	it('evento SEM bloco giftRegistry: FEATURE_DISABLED (desabilitado por padrão)', async () => {
		const eventId = await makeTestEvent({ withSettingsBlock: false });
		const giftId = await makeTestGift(eventId, { desiredQuantity: 1 });
		const r = await createReservation(guestCtx(eventId, 'inv-noblock'), { giftId, quantity: 1, idempotencyKey: uuid() });
		expect(r.errorCode).toBe('FEATURE_DISABLED');
	});
});

describe('Cancelamento', () => {
	it('cancelar libera a unidade para outro convidado; re-executar é no-op idempotente', async () => {
		const eventId = await makeTestEvent();
		const giftId = await makeTestGift(eventId, { desiredQuantity: 1 });
		const a = guestCtx(eventId, 'inv-cancel-a');
		const b = guestCtx(eventId, 'inv-cancel-b');

		await createReservation(a, { giftId, quantity: 1, idempotencyKey: uuid() });
		const c1 = await cancelReservation(a, { giftId, idempotencyKey: uuid() });
		const c2 = await cancelReservation(a, { giftId, idempotencyKey: uuid() });
		const rB = await createReservation(b, { giftId, quantity: 1, idempotencyKey: uuid() });

		expect(c1.data!.cancelled).toBe(true);
		expect(c2.data!.cancelled).toBe(false);
		expect(rB.success).toBe(true);
	});
});
