/**
 * Testes — admin-ops-utils (bloco 06.5)
 *
 * Regra central: as ações apresentadas na UI são EXATAMENTE as que a
 * máquina de estados do domínio permite (sem tabela paralela).
 */

import { describe, it, expect } from 'vitest';
import {
	purchaseAllowedActions,
	needsAdminReview,
	RESERVATION_STATUS_LABELS,
	PURCHASE_STATUS_LABELS,
} from './admin-ops-utils';
import type { GiftPurchase, GiftReservationStatus } from './types';

function purchase(partial: Partial<GiftPurchase>): GiftPurchase {
	return {
		id: 'p1',
		eventId: 'e1',
		giftId: 'g1',
		quantity: 1,
		reportedProductUrl: 'https://loja.example/x',
		productMatchStatus: 'matched',
		status: 'reported',
		createdAt: new Date(),
		updatedAt: new Date(),
		idempotencyKey: 'k',
		source: 'guest',
		...partial,
	};
}

describe('purchaseAllowedActions', () => {
	it('reported → reconhecer ou cancelar (nunca recebida direto)', () => {
		expect(purchaseAllowedActions('reported')).toEqual(['acknowledged', 'cancelled']);
	});

	it('acknowledged → receber ou cancelar', () => {
		expect(purchaseAllowedActions('acknowledged')).toEqual(['received', 'cancelled']);
	});

	it('received → terminais: nenhuma ação', () => {
		expect(purchaseAllowedActions('received')).toEqual([]);
	});

	it('cancelled → terminais: nenhuma ação', () => {
		expect(purchaseAllowedActions('cancelled')).toEqual([]);
	});

	it('pending_review → reconhecida ou cancelada, NUNCA recebida direto', () => {
		const actions = purchaseAllowedActions('pending_review');
		expect(actions).toEqual(['acknowledged', 'cancelled']);
		expect(actions).not.toContain('received');
	});
});

describe('needsAdminReview', () => {
	it('pendente de revisão entra', () => {
		expect(needsAdminReview(purchase({ status: 'pending_review' }))).toBe(true);
	});

	it('URL divergente (mismatch/needs_review) entra', () => {
		expect(needsAdminReview(purchase({ productMatchStatus: 'mismatch' }))).toBe(true);
		expect(needsAdminReview(purchase({ productMatchStatus: 'needs_review' }))).toBe(true);
	});

	it('compra normal casada fora da fila', () => {
		expect(needsAdminReview(purchase({ productMatchStatus: 'matched' }))).toBe(false);
		expect(needsAdminReview(purchase({ productMatchStatus: 'unverified' }))).toBe(false);
	});
});

describe('rótulos', () => {
	it('todo estado de reserva tem rótulo', () => {
		const statuses: GiftReservationStatus[] = ['active', 'expired', 'cancelled', 'converted'];
		for (const s of statuses) expect(RESERVATION_STATUS_LABELS[s]).toBeTruthy();
	});

	it('todo estado de compra (inclui pending_review) tem rótulo', () => {
		const statuses = ['reported', 'acknowledged', 'received', 'cancelled', 'pending_review'] as const;
		for (const s of statuses) expect(PURCHASE_STATUS_LABELS[s]).toBeTruthy();
	});
});