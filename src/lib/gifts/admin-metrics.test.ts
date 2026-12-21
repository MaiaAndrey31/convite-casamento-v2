/**
 * Testes — Indicadores do Painel Administrativo (ETAPA 06.2)
 * Módulo puro: sem Firestore, sem rede. Cobertura dos critérios do §7–§9
 * do briefing da ETAPA 06 (escopos documentados em admin-metrics.ts).
 */

import { describe, expect, it } from 'vitest';
import { buildGiftsOverview } from './admin-metrics';
import type { Gift, GiftPurchase, GiftReservation } from './types';

const NOW = new Date('2026-12-18T12:00:00Z');
const in1h = new Date(NOW.getTime() + 60 * 60 * 1000);
const in30m = new Date(NOW.getTime() + 30 * 60 * 1000);
const expired = new Date(NOW.getTime() - 60_000);

function gift(id: string, over: Partial<Gift> = {}): Gift {
	return {
		id, eventId: 'ev', title: id, productUrl: `https://loja.example/${id}`,
		additionalImages: [], storeName: 'Loja', storeDomain: 'loja.example',
		categoryId: 'c1', desiredQuantity: 2, publicationStatus: 'published',
		featured: false, sortOrder: 0, version: 0, createdAt: NOW, updatedAt: NOW,
		createdBy: 'a', updatedBy: 'a', ...over,
	};
}
function res(giftId: string, quantity: number, status: GiftReservation['status'], expiresAt: Date): GiftReservation {
	return { id: `r-${giftId}-${status}`, eventId: 'ev', giftId, invitationId: 'inv', quantity, status, createdAt: NOW, expiresAt, updatedAt: NOW, idempotencyKey: `k-${giftId}` };
}
function pur(giftId: string, quantity: number, status: GiftPurchase['status'] | 'pending_review', extra: Partial<GiftPurchase> = {}): GiftPurchase {
	return { id: `p-${giftId}-${status}`, eventId: 'ev', giftId, quantity, status: status as GiftPurchase['status'], reportedProductUrl: 'https://loja.example/x', productMatchStatus: 'unverified', createdAt: NOW, updatedAt: NOW, idempotencyKey: `pk-${giftId}`, source: 'guest', ...extra };
}

describe('buildGiftsOverview — linhas por presente', () => {
	it('reserva ativa expirada não conta; ativa válida conta', () => {
		const o = buildGiftsOverview([gift('g1')], [res('g1', 1, 'active', expired), res('g1', 1, 'active', in1h)], [], NOW);
		expect(o.rows[0].reserved).toBe(1);
		expect(o.rows[0].availability.remaining).toBe(1);
	});
	it('compras válidas contam; pending_review e cancelled não; received é subconjunto', () => {
		const o = buildGiftsOverview([gift('g1')], [], [
			pur('g1', 1, 'reported'), pur('g1', 1, 'received'), pur('g1', 1, 'pending_review'), pur('g1', 1, 'cancelled'),
		], NOW);
		expect(o.rows[0].purchased).toBe(2);
		expect(o.rows[0].received).toBe(1);
		expect(o.rows[0].pendingReview).toBe(1);
	});
	it('arquivado não entra em unidades mas conta em "arquivados"', () => {
		const o = buildGiftsOverview([gift('g1', { publicationStatus: 'archived', desiredQuantity: 5 })], [], [], NOW);
		expect(o.metrics.desiredUnits).toBe(0);
		expect(o.metrics.archived).toBe(1);
	});
	it('progresso de compras: reservas NÃO contam como compras', () => {
		const o = buildGiftsOverview([gift('g1', { desiredQuantity: 4 })], [res('g1', 2, 'active', in1h)], [pur('g1', 1, 'reported')], NOW);
		expect(o.metrics.purchaseProgressPct).toBe(25);
	});
	it('reservas expirando em ≤60min entram no indicador', () => {
		const o = buildGiftsOverview([gift('g1')], [res('g1', 1, 'active', in30m), res('g1', 1, 'active', new Date(NOW.getTime() + 3 * 3600_000))], [], NOW);
		expect(o.metrics.reservationsExpiringSoon).toBe(1);
	});
});

describe('buildGiftsOverview — estimativas financeiras', () => {
	it('publicados sem preço não somam zero: contam em withoutPrice', () => {
		const o = buildGiftsOverview([gift('g1', { estimatedPriceInCents: 10000 }), gift('g2', { estimatedPriceInCents: undefined })], [], [], NOW);
		expect(o.finance.publishedTotalCents).toBe(20000); // 10000 × desired 2
		expect(o.finance.withoutPrice).toBe(1);
	});
	it('moeda ≠ BRL não é somada; contada em otherCurrency', () => {
		const o = buildGiftsOverview([gift('g1', { estimatedPriceInCents: 10000, currency: 'USD' })], [], [], NOW);
		expect(o.finance.publishedTotalCents).toBe(0);
		expect(o.finance.otherCurrency).toBe(1);
	});
	it('rascunhos não entram na estimativa; compras informadas usam valor por unidade', () => {
		const o = buildGiftsOverview(
			[gift('g1', { estimatedPriceInCents: 5000 }), gift('g2', { publicationStatus: 'draft', estimatedPriceInCents: 9999 })],
			[], [pur('g1', 1, 'reported')], NOW,
		);
		expect(o.finance.purchasedTotalCents).toBe(5000);
		expect(o.finance.availableTotalCents).toBe(5000); // 5000 × (2−1)
	});
});