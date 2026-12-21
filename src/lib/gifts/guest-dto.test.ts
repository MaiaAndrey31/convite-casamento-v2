import { describe, expect, it } from 'vitest';
import { buildMyGiftState } from './guest-dto';
import type { Gift, GiftPurchase, GiftReservation } from './types';
import type { GiftRegistrySettings } from './settings';

const NOW = new Date('2026-12-21T12:00:00Z');

function gift(over: Partial<Gift> = {}): Gift {
	return {
		id: 'g1',
		eventId: 'e1',
		title: 'Panelas',
		productUrl: 'https://loja.example/panelas',
		storeName: 'Loja',
		storeDomain: 'loja.example',
		categoryId: 'cozinha',
		desiredQuantity: 2,
		publicationStatus: 'published',
		featured: false,
		sortOrder: 0,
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
	title: '',
	description: '',
	reservationEnabled: true,
	reservationDurationMinutes: 1440,
	hideFullyPurchased: true,
	showEstimatedPrices: true,
	deliveryInstructions: '',
	allowPurchaseWithoutReservation: true,
};

describe('buildMyGiftState', () => {
	it('reserva ativa aparece com remainingMs e isActive', () => {
		const r: GiftReservation = {
			id: 'r1', eventId: 'e1', giftId: 'g1', invitationId: 'i1', quantity: 1,
			status: 'active', createdAt: NOW, expiresAt: new Date(NOW.getTime() + 3600000), updatedAt: NOW, idempotencyKey: 'k',
		};
		const state = buildMyGiftState(gift(), [r], [], settings, NOW);
		expect(state.reservations).toHaveLength(1);
		expect(state.reservations[0].isActive).toBe(true);
		expect(state.reservations[0].remainingMs).toBe(3600000);
		expect(state.availability.remaining).toBe(1);
		expect(state.canReserve).toBe(true);
	});

	it('reserva expirada não conta como ativa', () => {
		const r: GiftReservation = {
			id: 'r1', eventId: 'e1', giftId: 'g1', invitationId: 'i1', quantity: 1,
			status: 'active', createdAt: NOW, expiresAt: new Date(NOW.getTime() - 1000), updatedAt: NOW, idempotencyKey: 'k',
		};
		const state = buildMyGiftState(gift(), [r], [], settings, NOW);
		expect(state.reservations[0].isActive).toBe(false);
		expect(state.availability.remaining).toBe(2);
	});

	it('compra pending_review não consome disponibilidade', () => {
		const p: GiftPurchase = {
			id: 'p1', eventId: 'e1', giftId: 'g1', quantity: 1, reportedProductUrl: 'https://x', productMatchStatus: 'unverified',
			status: 'pending_review', createdAt: NOW, updatedAt: NOW, idempotencyKey: 'k', source: 'guest',
		};
		const state = buildMyGiftState(gift(), [], [p], settings, NOW);
		expect(state.purchases[0].status).toBe('pending_review');
		expect(state.availability.remaining).toBe(2);
	});
});
