/**
 * Testes — Disponibilidade (fonte única, bloco 04.3/04.5)
 * Cobre a matriz do doc arquitetural §5: unidades, reservas válidas/
 * expiradas, compras válidas/canceladas, zero, negativo e inconsistência.
 */

import { describe, expect, it } from 'vitest';
import { computeAvailability, isReservationValid, canReduceQuantity } from './availability';
import { GiftDomainError } from './errors';

const NOW = new Date('2026-06-01T12:00:00.000Z');
const base = { now: NOW, validPurchases: 0, activeReservations: 0 };

describe('computeAvailability', () => {
	it('produto de 1 unidade sem compromissos → disponível, restante 1', () => {
		const r = computeAvailability({ ...base, desiredQuantity: 1 });
		expect(r).toMatchObject({ desired: 1, committed: 0, remaining: 1, derived: 'available' });
	});

	it('múltiplas unidades: 1 compra informada de 3 → parcialmente preenchido, restante 2', () => {
		const r = computeAvailability({ ...base, desiredQuantity: 3, validPurchases: 1 });
		expect(r).toMatchObject({ remaining: 2, derived: 'partially_fulfilled' });
	});

	it('reserva ativa consome disponibilidade', () => {
		const r = computeAvailability({ ...base, desiredQuantity: 2, activeReservations: 1 });
		expect(r).toMatchObject({ remaining: 1, derived: 'partially_reserved' });
	});

	it('exemplo do briefing: 3 desejadas, 1 comprada, 1 reservada → disponível 1', () => {
		const r = computeAvailability({ ...base, desiredQuantity: 3, validPurchases: 1, activeReservations: 1 });
		expect(r.remaining).toBe(1);
	});

	it('todas as unidades compradas → fully_fulfilled', () => {
		const r = computeAvailability({ ...base, desiredQuantity: 2, validPurchases: 2 });
		expect(r.derived).toBe('fully_fulfilled');
	});

	it('todas as unidades reservadas → fully_reserved', () => {
		const r = computeAvailability({ ...base, desiredQuantity: 2, activeReservations: 2 });
		expect(r.derived).toBe('fully_reserved');
	});

	it('disponibilidade zero nunca é negativa', () => {
		const r = computeAvailability({ ...base, desiredQuantity: 1, activeReservations: 1 });
		expect(r.remaining).toBe(0);
	});

	it('comprometido acima do desejado → PERSISTENCE_INCONSISTENCY (não clamp)', () => {
		expect(() => computeAvailability({ ...base, desiredQuantity: 1, validPurchases: 2 })).toThrow(GiftDomainError);
		try {
			computeAvailability({ ...base, desiredQuantity: 1, activeReservations: 3 });
		} catch (e) {
			expect((e as GiftDomainError).code).toBe('PERSISTENCE_INCONSISTENCY');
		}
	});

	it('valores não inteiros/negativos → PERSISTENCE_INCONSISTENCY', () => {
		expect(() => computeAvailability({ ...base, desiredQuantity: -1 })).toThrow(GiftDomainError);
		expect(() => computeAvailability({ ...base, desiredQuantity: 1.5 })).toThrow(GiftDomainError);
		expect(() => computeAvailability({ ...base, desiredQuantity: 2, validPurchases: 0.5 })).toThrow(GiftDomainError);
	});
});

describe('isReservationValid (limite exato da expiração)', () => {
	it('expiresAt > agora → válida', () => {
		expect(isReservationValid(new Date('2026-06-01T12:00:01Z'), NOW)).toBe(true);
	});
	it('expiresAt == agora → expirada', () => {
		expect(isReservationValid(NOW, NOW)).toBe(false);
	});
	it('expiresAt < agora → expirada', () => {
		expect(isReservationValid(new Date('2026-06-01T11:59:59Z'), NOW)).toBe(false);
	});
});

describe('canReduceQuantity (invariante I3)', () => {
	it('não reduz abaixo do comprometido (5 desejadas, 2 compras + 2 reservas → não pode 3)', () => {
		expect(canReduceQuantity(5, 3, 2, 2)).toBe(false);
	});
	it('redução até o comprometido é permitida', () => {
		expect(canReduceQuantity(5, 4, 2, 2)).toBe(true);
	});
	it('reservas expiradas não entram no cômputo (chegam já filtradas)', () => {
		expect(canReduceQuantity(5, 1, 0, 0)).toBe(true);
	});
});