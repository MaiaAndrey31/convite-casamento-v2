/**
 * Testes — toPurchaseRow (bloco 06.5): conversão pura, sem I/O.
 */

import { describe, it, expect } from 'vitest';
import { toPurchaseRow } from './admin-ops-dto';
import type { Gift, GiftPurchase } from './types';

const when = new Date('2026-12-19T12:00:00Z');

function purchase(partial: Partial<GiftPurchase> = {}): GiftPurchase {
	return {
		id: 'p1',
		eventId: 'e1',
		giftId: 'g1',
		invitationId: 'inv-1',
		quantity: 2,
		reportedProductUrl: 'https://loja.example/produto?ref=x',
		productMatchStatus: 'matched',
		status: 'reported',
		createdAt: when,
		updatedAt: when,
		idempotencyKey: 'k',
		source: 'guest',
		...partial,
	};
}

function gift(id: string, title: string): Gift {
	return {
		id,
		eventId: 'e1',
		title,
		description: undefined,
		productUrl: 'https://loja.example/produto',
		imageUrl: undefined,
		additionalImages: [],
		storeName: 'Loja',
		storeDomain: 'loja.example',
		categoryId: 'cat',
		estimatedPriceInCents: null,
		currency: 'BRL',
		desiredQuantity: 1,
		featured: false,
		sortOrder: 0,
		publicationStatus: 'published',
		version: 1,
		createdAt: when,
		updatedAt: when,
	} as unknown as Gift;
}

describe('toPurchaseRow', () => {
	it('resolve título do presente e nome do convidado', () => {
		const row = toPurchaseRow(purchase(), [gift('g1', 'Fritadeira Elétrica')], [{ invitationId: 'inv-1', fullName: 'Maria Silva' }]);
		expect(row.giftTitle).toBe('Fritadeira Elétrica');
		expect(row.guestName).toBe('Maria Silva');
		expect(row.createdAt).toBe(when.toISOString());
	});

	it('fallback quando presente/convidado não existem no mapa', () => {
		const row = toPurchaseRow(purchase({ giftId: 'desconhecido', invitationId: 'inv-x' }), [], []);
		expect(row.giftTitle).toBe('desconhecido');
		expect(row.guestName).toBe('');
	});

	it('preserva status pending_review e notas', () => {
		const row = toPurchaseRow(purchase({ status: 'pending_review', notes: 'conflito pós-expiração' }), [gift('g1', 'X')], []);
		expect(row.status).toBe('pending_review');
		expect(row.notes).toBe('conflito pós-expiração');
	});

	it('notes ausente vira string vazia (serializável)', () => {
		const row = toPurchaseRow(purchase(), [], []);
		expect(row.notes).toBe('');
	});
});