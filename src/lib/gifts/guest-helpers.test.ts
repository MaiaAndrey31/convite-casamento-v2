import { describe, expect, it } from 'vitest';
import { formatExpiryDateTime, formatRemainingMs, getRemainingMs, isExpired } from './guest-expiry';
import { getMaxSelectableQuantity, shouldShowQuantitySelector, validateGuestQuantity } from './guest-quantity';

describe('guest-expiry', () => {
	it('calcula restante e expiração', () => {
		const now = new Date('2026-12-21T12:00:00Z');
		expect(getRemainingMs('2026-12-21T13:00:00Z', now)).toBe(3600000);
		expect(isExpired('2026-12-21T11:59:59Z', now)).toBe(true);
		expect(isExpired('2026-12-21T13:00:00Z', now)).toBe(false);
	});
	it('formata restante', () => {
		expect(formatRemainingMs(3600000)).toBe('1h 0m');
		expect(formatRemainingMs(90000)).toBe('1m 30s');
		expect(formatRemainingMs(0)).toBe('expirada');
	});
	it('formata data de expiração', () => {
		expect(formatExpiryDateTime('invalid')).toBe('');
		expect(formatExpiryDateTime('2026-12-21T13:00:00Z')).not.toBe('');
	});
});

describe('guest-quantity', () => {
	it('aceita inteiro dentro da disponibilidade', () => {
		expect(validateGuestQuantity(2, 3)).toEqual({ ok: true, quantity: 2 });
	});
	it('rejeita zero, negativo, fracionário e acima do restante', () => {
		expect(validateGuestQuantity(0, 3).ok).toBe(false);
		expect(validateGuestQuantity(-1, 3).ok).toBe(false);
		expect(validateGuestQuantity(1.5, 3).ok).toBe(false);
		expect(validateGuestQuantity(4, 3).ok).toBe(false);
		expect(validateGuestQuantity('1', 3).ok).toBe(false);
	});
	it('seletor só aparece com mais de 1 unidade', () => {
		expect(shouldShowQuantitySelector(1)).toBe(false);
		expect(shouldShowQuantitySelector(2)).toBe(true);
		expect(getMaxSelectableQuantity(-1)).toBe(0);
	});
});
