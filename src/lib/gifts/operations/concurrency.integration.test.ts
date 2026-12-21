/**
 * INTEGRAÇÃO — Concorrência real no Firebase Emulator (bloco 04.5)
 * Cenários 1–5, 14 e 15 do briefing. Operações reais em paralelo via
 * Promise.allSettled; estado final persistido é conferido no banco.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
	makeTestEvent,
	makeTestGift,
	guestCtx,
	uuid,
	rawGift,
	listReservations,
	listPurchases,
} from './integration-helpers';
import { createReservation, cancelReservation, convertReservation } from './reservations';
import { reportPurchase } from './purchases';
import { setGiftDesiredQuantity } from './admin';
import { setGiftPublication } from '@/lib/repositories/gift-catalog.repository';
import { getGiftAvailability } from '@/lib/repositories/gift-registry.repository';

const ADMIN = { eventId: '', actorUid: 'test-admin-uid' };

let eventId: string;

beforeAll(async () => {
	eventId = await makeTestEvent();
	ADMIN.eventId = eventId;
});

afterAll(async () => {
	// Dados fictícios ficam no emulador (memória); não há limpeza obrigatória.
});

describe('Cenário 1/2 — último unitário disputado', () => {
	it('dois convidados disputam a ÚLTIMA unidade: apenas um reserva', async () => {
		const giftId = await makeTestGift(eventId, { desiredQuantity: 1 });
		const [a, b] = await Promise.allSettled([
			createReservation(guestCtx(eventId, 'inv-alfa'), { giftId, quantity: 1, idempotencyKey: uuid() }),
			createReservation(guestCtx(eventId, 'inv-bravo'), { giftId, quantity: 1, idempotencyKey: uuid() }),
		]);

		const outcomes = [a, b].map((r) => (r.status === 'fulfilled' ? (r.value.success ? 'ok' : `fail:${r.value.errorCode}`) : 'rejected'));
		const okCount = outcomes.filter((o) => o === 'ok').length;
		expect(okCount).toBe(1);

		const persisted = await listReservations(eventId, giftId);
		const active = persisted.filter((r) => r.status === 'active');
		expect(active).toHaveLength(1);
		const gift = await rawGift(eventId, giftId);
		expect(gift.version).toBeGreaterThanOrEqual(1);
	});

	it('DEZ convidados disputam UMA unidade: exatamente um reserva', async () => {
		const giftId = await makeTestGift(eventId, { desiredQuantity: 1 });
		const results = await Promise.allSettled(
			Array.from({ length: 10 }, (_, i) =>
				createReservation(guestCtx(eventId, `inv-${i}`), { giftId, quantity: 1, idempotencyKey: uuid() }),
			),
		);
		const okCount = results.filter((r) => r.status === 'fulfilled' && r.value.success).length;
		expect(okCount).toBe(1);

		const persisted = await listReservations(eventId, giftId);
		expect(persisted.filter((r) => r.status === 'active')).toHaveLength(1);
	});
});

describe('Cenário 3 — múltiplas unidades em paralelo', () => {
	it('3 unidades, 5 convidados × 1 unidade: no máximo 3 reservas ativas', async () => {
		const giftId = await makeTestGift(eventId, { desiredQuantity: 3 });
		const results = await Promise.allSettled(
			Array.from({ length: 5 }, (_, i) =>
				createReservation(guestCtx(eventId, `multi-${i}`), { giftId, quantity: 1, idempotencyKey: uuid() }),
			),
		);
		const okCount = results.filter((r) => r.status === 'fulfilled' && r.value.success).length;
		expect(okCount).toBe(3);

		const snap = await getGiftAvailability(eventId, giftId);
		expect(snap.availability.remaining).toBe(0);
		expect((await listReservations(eventId, giftId)).filter((r) => r.status === 'active')).toHaveLength(3);
	});
});

describe('Cenário 4 — reserva concorrente com compra direta', () => {
	it('reserva e compra simultâneas na última unidade: só uma consome', async () => {
		const giftId = await makeTestGift(eventId, { desiredQuantity: 1 });
		const [res, com] = await Promise.allSettled([
			createReservation(guestCtx(eventId, 'inv-reserva'), { giftId, quantity: 1, idempotencyKey: uuid() }),
			reportPurchase(guestCtx(eventId, 'inv-compra'), {
				giftId, quantity: 1, reportedProductUrl: 'https://loja-ficticia.example/produto/1', idempotencyKey: uuid(),
			}),
		]);
		const consumed =
			(res.status === 'fulfilled' && res.value.success ? 1 : 0) +
			(com.status === 'fulfilled' && com.value.success && !com.value.data?.pendingReview ? 1 : 0);
		expect(consumed).toBe(1);

		const snap = await getGiftAvailability(eventId, giftId);
		expect(snap.availability.remaining).toBe(0);
	});
});

describe('Cenário 5 — conversão concorrente com cancelamento', () => {
	it('converter e cancelar a mesma reserva simultaneamente: estado final coerente', async () => {
		const giftId = await makeTestGift(eventId, { desiredQuantity: 1 });
		const res = await createReservation(guestCtx(eventId, 'inv-coerce'), { giftId, quantity: 1, idempotencyKey: uuid() });
		expect(res.success).toBe(true);
		const reservationId = res.data!.reservationId;

		const [conv, canc] = await Promise.allSettled([
			convertReservation(guestCtx(eventId, 'inv-coerce'), { giftId, reservationId, idempotencyKey: uuid() }),
			cancelReservation(guestCtx(eventId, 'inv-coerce'), { giftId, idempotencyKey: uuid() }),
		]);

		const persisted = (await listReservations(eventId, giftId))[0]!;
		const purchases = await listPurchases(eventId, giftId);
		const converted = persisted.status === 'converted';
		const cancelled = persisted.status === 'cancelled';
		expect(converted || cancelled).toBe(true);
		if (converted) expect(purchases).toHaveLength(1);
		else expect(purchases).toHaveLength(0);
		void conv; void canc;
	});
});

describe('Cenário 14 — alteração de quantidade concorrente com reserva', () => {
	it('reduzir quantidade enquanto reserva ocorre: invariantes preservadas', async () => {
		const giftId = await makeTestGift(eventId, { desiredQuantity: 3 });
		const [qty, r1, r2] = await Promise.allSettled([
			setGiftDesiredQuantity(ADMIN, { giftId, newQuantity: 2, reason: 'ajuste de teste' }),
			createReservation(guestCtx(eventId, 'inv-q1'), { giftId, quantity: 1, idempotencyKey: uuid() }),
			createReservation(guestCtx(eventId, 'inv-q2'), { giftId, quantity: 1, idempotencyKey: uuid() }),
		]);
		void qty; void r1; void r2;

		const gift = await rawGift(eventId, giftId);
		const active = (await listReservations(eventId, giftId)).filter((r) => r.status === 'active');
		// Invariante: nunca comprometido > desejado.
		expect(active.reduce((acc, r) => acc + r.quantity, 0)).toBeLessThanOrEqual(gift.desiredQuantity);
	});
});

describe('Cenário 15 — arquivamento concorrente com reserva', () => {
	it('arquivar enquanto reserva ocorre: sem oversell e histórico preservado', async () => {
		const giftId = await makeTestGift(eventId, { desiredQuantity: 1 });
		const [arch, res] = await Promise.allSettled([
			setGiftPublication(eventId, giftId, 'archived', 'test-admin-uid'),
			createReservation(guestCtx(eventId, 'inv-arch'), { giftId, quantity: 1, idempotencyKey: uuid() }),
		]);
		void arch; void res;

		const gift = await rawGift(eventId, giftId);
		expect(gift.publicationStatus).toBe('archived');
		const persisted = await listReservations(eventId, giftId);
		expect(persisted.length).toBeLessThanOrEqual(1);

		// Após arquivado: novas reservas são recusadas.
		const after = await createReservation(guestCtx(eventId, 'inv-arch2'), { giftId, quantity: 1, idempotencyKey: uuid() });
		expect(after.success).toBe(false);
		expect(after.errorCode).toBe('GIFT_NOT_PUBLISHED');
	});
});