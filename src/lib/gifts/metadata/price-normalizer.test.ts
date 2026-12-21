/**
 * Testes do normalizador de preços — §11 (centavos inteiros, ambíguo = ausente).
 */

import { describe, expect, it } from 'vitest';
import { parsePriceString, parseStructuredPrice } from './price-normalizer';

describe('parsePriceString — formato brasileiro', () => {
	it('"R$ 1.299,90" → 129990 centavos', () => {
		expect(parsePriceString('R$ 1.299,90')).toBe(129990);
	});

	it('"1299,90" → 129990', () => {
		expect(parsePriceString('1299,90')).toBe(129990);
	});

	it('"1.299" (milhar inteiro) → 129900', () => {
		expect(parsePriceString('1.299')).toBe(129900);
	});

	it('"9.90" → 990', () => {
		expect(parsePriceString('9.90')).toBe(990);
	});

	it('"125" (inteiro) → 12500', () => {
		expect(parsePriceString('125')).toBe(12500);
	});
});

describe('parsePriceString — formato US estruturado', () => {
	it('"1299.90" → 129990', () => {
		expect(parsePriceString('1299.90')).toBe(129990);
	});

	it('"1,299.90" → 129990', () => {
		expect(parsePriceString('1,299.90')).toBe(129990);
	});
});

describe('parsePriceString — ambíguos NÃO viram preço (campo ausente)', () => {
	it.each([
		'12x de R$ 125,00',
		'12x R$ 125,00 sem juros',
		'A partir de R$ 1.500,00',
		'até R$ 50,00',
		'R$ 100,00 - R$ 200,00',
		'de R$ 89,90 ao mês',
	])('rejeita: %s', (raw) => {
		expect(parsePriceString(raw)).toBeUndefined();
	});

	it('moeda diferente de BRL → indefinido (sem conversão cambial)', () => {
		expect(parsePriceString('10.00', 'USD')).toBeUndefined();
	});

	it('vazio/lixo → indefinido', () => {
		expect(parsePriceString('')).toBeUndefined();
		expect(parsePriceString('abc')).toBeUndefined();
		expect(parsePriceString('12.345.678,90')).toBeUndefined();
	});
});

describe('parseStructuredPrice — JSON-LD', () => {
	it('número estruturado 149.5 + BRL → 14950', () => {
		expect(parseStructuredPrice(149.5, 'BRL')).toEqual({ inCents: 14950, currency: 'BRL' });
	});

	it('string "1299.90" + BRL → 129990', () => {
		expect(parseStructuredPrice('1299.90', 'BRL')).toEqual({ inCents: 129990, currency: 'BRL' });
	});

	it('string ambígua → undefined', () => {
		expect(parseStructuredPrice('12x de R$ 125', 'BRL')).toBeUndefined();
	});

	it('número fora do intervalo do domínio → undefined', () => {
		expect(parseStructuredPrice(0)).toBeUndefined();
		expect(parseStructuredPrice(-5)).toBeUndefined();
		expect(parseStructuredPrice(2_000_000)).toBeUndefined();
	});

	it('undefined/null → undefined', () => {
		expect(parseStructuredPrice(undefined)).toBeUndefined();
		expect(parseStructuredPrice(null)).toBeUndefined();
	});
});
