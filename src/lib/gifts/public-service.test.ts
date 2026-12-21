import { describe, expect, it } from 'vitest';
import { buildPublicCatalog } from './public-service';
import type { Gift, GiftCategory, GiftPurchase } from './types';
import type { GiftRegistrySettings } from './settings';

const NOW = new Date('2026-12-21T12:00:00Z');

function gift(over: Partial<Gift> = {}): Gift {
	return {
		id: 'g1',
		eventId: 'demo-evento-v2',
		title: 'Panelas',
		productUrl: 'https://loja.example/panelas',
		storeName: 'Loja',
		storeDomain: 'loja.example',
		categoryId: 'cozinha',
		desiredQuantity: 2,
		publicationStatus: 'published',
		featured: false,
		sortOrder: 1,
		version: 0,
		createdAt: NOW,
		updatedAt: NOW,
		createdBy: 'admin',
		updatedBy: 'admin',
		additionalImages: [],
		...over,
	} as Gift;
}

const settings: GiftRegistrySettings = {
	enabled: true,
	title: 'Presentes',
	description: '',
	reservationEnabled: true,
	reservationDurationMinutes: 1440,
	hideFullyPurchased: true,
	showEstimatedPrices: true,
	deliveryInstructions: 'Entregar na recepção.',
	allowPurchaseWithoutReservation: true,
};

const category: GiftCategory = {
	id: 'cozinha',
	eventId: 'demo-evento-v2',
	name: 'Cozinha',
	slug: 'cozinha',
	sortOrder: 0,
	active: true,
	createdAt: NOW,
	updatedAt: NOW,
};

describe('buildPublicCatalog', () => {
	it('desabilitado retorna vazio', () => {
		const r = buildPublicCatalog([gift()], [], [], [category], { ...settings, enabled: false }, NOW);
		expect(r.enabled).toBe(false);
		expect(r.gifts).toEqual([]);
	});

	it('exclui rascunhos e arquivados', () => {
		const r = buildPublicCatalog(
			[gift(), gift({ id: 'g2', publicationStatus: 'draft' }), gift({ id: 'g3', publicationStatus: 'archived' })],
			[], [], [category], settings, NOW,
		);
		expect(r.gifts.map((g) => g.id)).toEqual(['g1']);
	});

	it('oculta presente esgotado quando hideFullyPurchased', () => {
		const r = buildPublicCatalog(
			[gift({ desiredQuantity: 1 })],
			[{ id: 'r1', eventId: 'e', giftId: 'g1', invitationId: 'i', quantity: 1, status: 'active', createdAt: NOW, expiresAt: new Date(NOW.getTime() + 3600_000), updatedAt: NOW, idempotencyKey: 'k' }],
			[], [category], settings, NOW,
		);
		expect(r.gifts).toEqual([]);
	});

	it('conta reservas expiradas como livres', () => {
		const r = buildPublicCatalog(
			[gift({ desiredQuantity: 1 })],
			[{ id: 'r1', eventId: 'e', giftId: 'g1', invitationId: 'i', quantity: 1, status: 'active', createdAt: NOW, expiresAt: new Date(NOW.getTime() - 1000), updatedAt: NOW, idempotencyKey: 'k' }],
			[], [category], settings, NOW,
		);
		expect(r.gifts[0]?.availability.remaining).toBe(1);
	});

	it('não conta compras pending_review/cancelled', () => {
		const base = { eventId: 'e', giftId: 'g1', invitationId: 'i', quantity: 1, createdAt: NOW, updatedAt: NOW, idempotencyKey: 'k' };
		const r = buildPublicCatalog(
			[gift({ desiredQuantity: 2 })],
			[],
			[
				{ ...base, id: 'p1', status: 'pending_review', reportedProductUrl: 'https://x', productMatchStatus: 'unverified', source: 'guest' } as GiftPurchase,
				{ ...base, id: 'p2', status: 'cancelled', reportedProductUrl: 'https://x', productMatchStatus: 'unverified', source: 'guest' } as GiftPurchase,
			],
			[category], settings, NOW,
		);
		expect(r.gifts[0]?.availability.remaining).toBe(2);
	});

	it('featured primeiro e preço respeita showEstimatedPrices', () => {
		const r = buildPublicCatalog(
			[gift(), gift({ id: 'g2', featured: true, sortOrder: 9, estimatedPriceInCents: 1000 })],
			[], [], [category], { ...settings, showEstimatedPrices: false }, NOW,
		);
		expect(r.gifts[0]?.id).toBe('g2');
		expect(r.gifts[0]?.priceLabel).toBeNull();
		expect(r.gifts[0]?.estimatedPriceInCents).toBeUndefined();
	});
});
