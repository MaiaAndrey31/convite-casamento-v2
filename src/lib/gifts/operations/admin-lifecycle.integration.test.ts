/**
 * Cenários administrativos — Lista de Presentes (bloco 04.4b)
 *
 * Redução de quantidade (I3), reconciliação explícita de expiração (D4),
 * transições de compra pelo admin e cancelamento restaurando disponibilidade.
 * Emulador real, dados isolados.
 */

import { describe, expect, it } from 'vitest';
import { makeTestEvent, makeTestGift, guestCtx, uuid, listReservations, listPurchases, forceExpire, rawGift } from './integration-helpers';
import { createReservation } from './reservations';
import { reportPurchase, adminSetPurchaseStatus } from './purchases';
import { setGiftDesiredQuantity, reconcileReservations } from './admin';

describe('Redução de quantidade (I3)', () => {
	it('nunca reduz abaixo do comprometido; reduzir até o comprometido funciona', async () => {
		const eventId = await makeTestEvent();
		const giftId = await makeTestGift(eventId, { desiredQuantity: 3 });
		const admin = { eventId, actorUid: 'admin-qtd' };

		await createReservation(guestCtx(eventId, 'inv-qtd'), { giftId, quantity: 2, idempotencyKey: uuid() });
		const below = await setGiftDesiredQuantity(admin, { giftId, newQuantity: 1 });
		expect(below.errorCode).toBe('QUANTITY_BELOW_COMMITTED');
		expect((await rawGift(eventId, giftId)).desiredQuantity).toBe(3);
		const exact = await setGiftDesiredQuantity(admin, { giftId, newQuantity: 2 });
		expect(exact.success).toBe(true);
		expect((await rawGift(eventId, giftId)).desiredQuantity).toBe(2);
	});

	it('reserva expirada NÃO impede a redução (comprometido considera só ativas)', async () => {
		const eventId = await makeTestEvent();
		const giftId = await makeTestGift(eventId, { desiredQuantity: 3 });
		const admin = { eventId, actorUid: 'admin-qtd2' };

		const res = await createReservation(guestCtx(eventId, 'inv-qtd-exp'), { giftId, quantity: 3, idempotencyKey: uuid() });
		await forceExpire(eventId, res.data!.reservationId);
		const r = await setGiftDesiredQuantity(admin, { giftId, newQuantity: 1 });
		expect(r.success).toBe(true);
	});
});

describe('Reconciliação de expiração (D4)', () => {
	it('reconcile grava "expired" só nas vencidas; re-execução é idempotente', async () => {
		const eventId = await makeTestEvent();
		const giftId = await makeTestGift(eventId, { desiredQuantity: 3 });
		const admin = { eventId, actorUid: 'admin-rec' };

		await createReservation(guestCtx(eventId, 'inv-rec'), { giftId, quantity: 1, idempotencyKey: uuid() });
		const resId = (await listReservations(eventId, giftId))[0]!.id;
		await forceExpire(eventId, resId);
		const v0 = (await rawGift(eventId, giftId)).version;
		const r1 = await reconcileReservations(admin, { giftId });
		const v1 = (await rawGift(eventId, giftId)).version;
		const r2 = await reconcileReservations(admin, { giftId });
		const v2 = (await rawGift(eventId, giftId)).version;

		expect(r1.data!.expiredCount).toBe(1);
		expect((await listReservations(eventId, giftId))[0]!.status).toBe('expired');
		expect(v1).toBe(v0 + 1);
		expect(r2.data!.expiredCount).toBe(0);
		expect(v2).toBe(v1); // nada mudou → sem segundo bump
	});
});

describe('Transições de compra pelo admin', () => {
	it('reported → acknowledged → received; estado persiste a cada passo', async () => {
		const eventId = await makeTestEvent();
		const giftId = await makeTestGift(eventId, { desiredQuantity: 1 });
		const admin = { eventId, actorUid: 'admin-st' };

		const buy = await reportPurchase(guestCtx(eventId, 'inv-st'), {
			giftId, quantity: 1, reportedProductUrl: 'https://loja-ficticia.example/produto/1', idempotencyKey: uuid(),
		});
		expect(buy.success).toBe(true);
		const purchaseId = buy.data!.purchaseId;

		await adminSetPurchaseStatus(admin, { purchaseId, targetStatus: 'acknowledged' });
		expect((await listPurchases(eventId, giftId))[0]!.status).toBe('acknowledged');
		await adminSetPurchaseStatus(admin, { purchaseId, targetStatus: 'received' });
		expect((await listPurchases(eventId, giftId))[0]!.status).toBe('received');
	});

	it('transição inválida de estado terminal (received → received): INVALID_TRANSITION, nada muda', async () => {
		const eventId = await makeTestEvent();
		const giftId = await makeTestGift(eventId, { desiredQuantity: 1 });
		const admin = { eventId, actorUid: 'admin-bad' };

		const buy = await reportPurchase(guestCtx(eventId, 'inv-bad'), {
			giftId, quantity: 1, reportedProductUrl: 'https://loja-ficticia.example/produto/1', idempotencyKey: uuid(),
		});
		await adminSetPurchaseStatus(admin, { purchaseId: buy.data!.purchaseId, targetStatus: 'acknowledged' });
		await adminSetPurchaseStatus(admin, { purchaseId: buy.data!.purchaseId, targetStatus: 'received' });
		const again = await adminSetPurchaseStatus(admin, { purchaseId: buy.data!.purchaseId, targetStatus: 'received' });
		expect(again.success).toBe(false);
		expect(again.errorCode).toBe('INVALID_TRANSITION');
	});

	it('cancelar compra restaura disponibilidade para novo convidado', async () => {
		const eventId = await makeTestEvent();
		const giftId = await makeTestGift(eventId, { desiredQuantity: 1 });
		const admin = { eventId, actorUid: 'admin-cancel' };

		const buy = await reportPurchase(guestCtx(eventId, 'inv-ac-a'), {
			giftId, quantity: 1, reportedProductUrl: 'https://loja-ficticia.example/produto/1', idempotencyKey: uuid(),
		});
		await adminSetPurchaseStatus(admin, { purchaseId: buy.data!.purchaseId, targetStatus: 'cancelled', reason: 'duplicada' });
		const rB = await createReservation(guestCtx(eventId, 'inv-ac-b'), { giftId, quantity: 1, idempotencyKey: uuid() });

		expect((await listPurchases(eventId, giftId))[0]!.status).toBe('cancelled');
		expect(rB.success).toBe(true);
	});
});
