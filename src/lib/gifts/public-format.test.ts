import { describe, expect, it } from 'vitest';
import { formatPublicPrice, getPublicAvailabilityLabel, getPublicAvailabilitySummary } from './public-format';

describe('formatPublicPrice', () => {
	it('retorna null quando preços ocultos ou ausentes', () => {
		expect(formatPublicPrice(undefined, true)).toBeNull();
		expect(formatPublicPrice(12990, false)).toBeNull();
	});
	it('formata BRL quando visível', () => {
		expect(formatPublicPrice(12990, true)).toContain('129');
	});
});

describe('rótulos de disponibilidade', () => {
	it('mapeia derivados para pt-BR', () => {
		expect(getPublicAvailabilityLabel('available')).toBe('Disponível');
		expect(getPublicAvailabilityLabel('fully_fulfilled')).toBe('Presenteado');
		expect(getPublicAvailabilityLabel('fully_reserved')).toBe('Reservado');
	});
	it('resumo mostra restantes quando há compromissos', () => {
		expect(getPublicAvailabilitySummary({ desired: 3, committed: 1, remaining: 2, derived: 'partially_reserved' })).toContain('2 de 3');
	});
});
