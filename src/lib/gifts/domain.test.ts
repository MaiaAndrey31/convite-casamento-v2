/**
 * Testes — Máquina de estados + settings + idempotência + DTOs (fundação 04.3)
 */

import { describe, expect, it } from 'vitest';
import {
	assertGiftPublicationTransition,
	assertReservationTransition,
	assertPurchaseTransition,
	isTerminalReservationStatus,
	isTerminalPurchaseStatus,
} from './state-machine';
import { GiftDomainError } from './errors';
import { resolveGiftRegistrySettings, GIFT_REGISTRY_DEFAULTS } from './settings';
import { canonicalSerialize, buildIdempotencySignature } from './idempotency';
import { toGiftPublicDTO, toMyReservationDTO, toGiftPurchaseAdminDTO } from './dto';
import type { Gift, GiftPurchase, GiftReservation } from './types';

function expectInvalid(fn: () => void) {
	expect(fn).toThrow(GiftDomainError);
	try { fn(); } catch (e) { expect((e as GiftDomainError).code).toBe('INVALID_TRANSITION'); }
}

describe('publicação do presente', () => {
	it('transições válidas: draft→published, published→archived, archived→published', () => {
		expect(() => assertGiftPublicationTransition('draft', 'published')).not.toThrow();
		expect(() => assertGiftPublicationTransition('published', 'archived')).not.toThrow();
		expect(() => assertGiftPublicationTransition('archived', 'published')).not.toThrow();
	});
	it('proibidas: draft→archived, published→published, archived→draft, archived→archived', () => {
		expectInvalid(() => assertGiftPublicationTransition('draft', 'archived'));
		expectInvalid(() => assertGiftPublicationTransition('published', 'published'));
		expectInvalid(() => assertGiftPublicationTransition('archived', 'draft'));
		expectInvalid(() => assertGiftPublicationTransition('archived', 'archived'));
	});
});

describe('reserva', () => {
	it('active→cancelled e active→converted (em transação)', () => {
		expect(() => assertReservationTransition('active', 'cancelled', 'transaction')).not.toThrow();
		expect(() => assertReservationTransition('active', 'converted', 'transaction')).not.toThrow();
	});
	it('expired exige reconciliação explícita (nunca por transação comum/leitura)', () => {
		expectInvalid(() => assertReservationTransition('active', 'expired', 'transaction'));
		expect(() => assertReservationTransition('active', 'expired', 'reconciliation')).not.toThrow();
	});
	it('estados terminais não reabrem', () => {
		expectInvalid(() => assertReservationTransition('cancelled', 'active', 'transaction'));
		expectInvalid(() => assertReservationTransition('converted', 'active', 'transaction'));
		expectInvalid(() => assertReservationTransition('expired', 'active', 'reconciliation'));
		expect(isTerminalReservationStatus('expired')).toBe(true);
		expect(isTerminalReservationStatus('active')).toBe(false);
	});
});

describe('compra', () => {
	it('fluxo reported→acknowledged→received', () => {
		expect(() => assertPurchaseTransition('reported', 'acknowledged')).not.toThrow();
		expect(() => assertPurchaseTransition('acknowledged', 'received')).not.toThrow();
	});
	it('cancelamento só antes de received', () => {
		expect(() => assertPurchaseTransition('reported', 'cancelled')).not.toThrow();
		expect(() => assertPurchaseTransition('acknowledged', 'cancelled')).not.toThrow();
		expectInvalid(() => assertPurchaseTransition('received', 'cancelled'));
		expectInvalid(() => assertPurchaseTransition('cancelled', 'reported'));
		expect(isTerminalPurchaseStatus('received')).toBe(true);
	});
	it('pending_review não chega direto a received', () => {
		expectInvalid(() => assertPurchaseTransition('pending_review', 'received'));
		expect(() => assertPurchaseTransition('pending_review', 'cancelled')).not.toThrow();
	});
});

describe('settings giftRegistry', () => {
	it('bloco ausente → defaults seguros, habilitado=false', () => {
		expect(resolveGiftRegistrySettings(undefined)).toEqual(GIFT_REGISTRY_DEFAULTS);
		expect(resolveGiftRegistrySettings(undefined).enabled).toBe(false);
	});
	it('bloco parcial mantém defaults nos demais campos', () => {
		const s = resolveGiftRegistrySettings({ enabled: true, reservationDurationMinutes: 60 });
		expect(s.enabled).toBe(true);
		expect(s.reservationDurationMinutes).toBe(60);
		expect(s.hideFullyPurchased).toBe(true);
		expect(s.reservationEnabled).toBe(true);
	});
	it('valores inválidos caem no default (não fail-open)', () => {
		const s = resolveGiftRegistrySettings({ enabled: 'true', reservationDurationMinutes: 0 });
		expect(s.enabled).toBe(false);
		expect(s.reservationDurationMinutes).toBe(1440);
	});
	it('default do prazo = 1440 minutos (24h, decisão D3)', () => {
		expect(GIFT_REGISTRY_DEFAULTS.reservationDurationMinutes).toBe(1440);
	});
});

describe('idempotência — assinatura determinística', () => {
	const params = { giftId: 'g1', quantity: 2, reportedProductUrl: 'https://loja.example/x' };
	it('ordem das chaves não altera a assinatura', () => {
		const a = canonicalSerialize({ a: 1, b: 2 });
		const b = canonicalSerialize({ b: 2, a: 1 });
		expect(a).toBe(b);
	});
	it('parâmetros diferentes → assinaturas diferentes', () => {
		const x = buildIdempotencySignature({ eventId: 'e', actorId: 'a', operation: 'reserve', params });
		const y = buildIdempotencySignature({ eventId: 'e', actorId: 'a', operation: 'reserve', params: { ...params, quantity: 3 } });
		expect(x).not.toBe(y);
	});
	it('ator ou evento diferentes → assinaturas diferentes (chave não cruza terceiros)', () => {
		const x = buildIdempotencySignature({ eventId: 'e1', actorId: 'a', operation: 'reserve', params });
		const y = buildIdempotencySignature({ eventId: 'e1', actorId: 'b', operation: 'reserve', params });
		const z = buildIdempotencySignature({ eventId: 'e2', actorId: 'a', operation: 'reserve', params });
		expect(x).not.toBe(y);
		expect(x).not.toBe(z);
	});
	it('valor não serializável → erro (sem ambiguidade silenciosa)', () => {
		expect(() => canonicalSerialize({ fn: () => 1 })).toThrow(TypeError);
	});
});

describe('DTOs públicos — lista explícita de campos', () => {
	const gift: Gift = {
		id: 'g1', eventId: 'e1', title: 'Panela', productUrl: 'https://loja.example/p',
		storeName: 'Loja', storeDomain: 'loja.example', categoryId: 'c1',
		desiredQuantity: 1, publicationStatus: 'published', featured: false, sortOrder: 0,
		version: 7, createdAt: new Date(), updatedAt: new Date(), createdBy: 'uid', updatedBy: 'uid',
		additionalImages: [], estimatedPriceInCents: 12990, currency: 'BRL',
	};
	it('DTO público omite campos internos (version, createdBy, eventId, audit)', () => {
		const dto = toGiftPublicDTO(gift, 'available');
		expect(Object.keys(dto)).not.toContain('version');
		expect(Object.keys(dto)).not.toContain('createdBy');
		expect(Object.keys(dto)).not.toContain('eventId');
		expect(dto.estimatedPriceInCents).toBe(12990);
	});
	it('minha reserva expõe apenas o necessário, com expiresAt ISO', () => {
		const r: GiftReservation = {
			id: 'r1', eventId: 'e1', giftId: 'g1', invitationId: 'inv-privado',
			quantity: 1, status: 'active', createdAt: new Date(), expiresAt: new Date('2026-06-02T12:00:00Z'),
			updatedAt: new Date(), idempotencyKey: 'chave-secreta',
		};
		const dto = toMyReservationDTO(r);
		expect(dto).not.toHaveProperty('invitationId');
		expect(dto).not.toHaveProperty('idempotencyKey');
		expect(dto.expiresAt).toBe('2026-06-02T12:00:00.000Z');
	});
	it('DTO administrativo mantém rastreabilidade (notes, status, source)', () => {
		const p: GiftPurchase = {
			id: 'p1', eventId: 'e1', giftId: 'g1', quantity: 1,
			reportedProductUrl: 'https://loja.example/comprado', productMatchStatus: 'unverified',
			status: 'reported', notes: 'obs', createdAt: new Date(), updatedAt: new Date(),
			idempotencyKey: 'k', source: 'guest', invitationId: 'inv-1',
		};
		const dto = toGiftPurchaseAdminDTO(p);
		expect(dto.status).toBe('reported');
		expect(dto.notes).toBe('obs');
		expect(dto.source).toBe('guest');
	});
});