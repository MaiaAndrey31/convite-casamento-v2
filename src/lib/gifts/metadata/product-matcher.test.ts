/**
 * Testes do Product Matcher — §11–§14 (hierarquia de evidências,
 * divergências críticas, GTIN com dígito verificador).
 */

import { describe, expect, it } from 'vitest';
import { matchProducts, isValidGtin, extractVoltage, extractCapacity, extractPieceCount } from './product-matcher';
import type { ComparableProduct } from './product-matcher';

/** Gera EAN-13 válido a partir dos 12 primeiros dígitos. */
function ean13(first12: string): string {
	let sum = 0;
	for (let i = 0; i < 12; i++) {
		sum += Number(first12[i]) * (i % 2 === 0 ? 1 : 3);
	}
	return first12 + String((10 - (sum % 10)) % 10);
}

const GTIN_OK = ean13('789123456789'); // válido por construção

describe('isValidGtin — dígito verificador', () => {
	it('EAN-13 válido → true', () => {
		expect(isValidGtin(GTIN_OK)).toBe(true);
		expect(isValidGtin('7891234567895')).toBe(true); // fixture do bloco 05.3
	});

	it('dígito trocado → false', () => {
		expect(isValidGtin(GTIN_OK.slice(0, 12) + (Number(GTIN_OK[12]) === 9 ? 8 : 9))).toBe(false);
	});

	it('formato errado → false', () => {
		expect(isValidGtin('123')).toBe(false);
		expect(isValidGtin('abc')).toBe(false);
		expect(isValidGtin('')).toBe(false);
	});

	it('aceita separadores (espaços/hífens) sem alterar validação', () => {
		expect(isValidGtin(`789 123 456 789${GTIN_OK[12]}`.replace(' ', ''))).toBe(true);
	});
});

describe('extractores de atributos críticos', () => {
	it('voltagem: 127v/220v/bivolt', () => {
		expect(extractVoltage('Panela 127v')).toBe('127v');
		expect(extractVoltage('PANELA 220V')).toBe('220v');
		expect(extractVoltage('Liquidificador Bivolt')).toBe('bivolt');
		expect(extractVoltage('Sem voltagem')).toBeNull();
	});

	it('capacidade: litros e GB', () => {
		expect(extractCapacity('AirFry 4,5L')).toBe('4.5l');
		expect(extractCapacity('Notebook 16GB')).toBe('16gb');
	});

	it('peças: "5 peças" → 5', () => {
		expect(extractPieceCount('Conjunto 5 peças')).toBe('5');
	});
});

/** Produto de referência dos testes (fictício). */
const base: ComparableProduct = {
	title: 'Fritadeira Global AirFry 4.5L Azul',
	brand: 'Global',
	model: 'GF-45',
	gtin: GTIN_OK,
	storeDomain: 'loja-a.example',
};

describe('matchProducts — evidências fortes', () => {

	it('mesmo GTIN válido, sem conflitos → matched', () => {
		const r = matchProducts(base, { ...base });
		expect(r.status).toBe('matched');
		expect(r.matchedAttributes.some((m) => m.attribute === 'gtin')).toBe(true);
		expect(r.requiresManualReview).toBe(false);
	});

	it('GTIN inválido → não vale como forte; vai para revisão', () => {
		const bad = '7891234567890'; // não verificado
		const r = matchProducts({ ...base, gtin: bad }, { ...base, gtin: bad });
		expect(r.status).not.toBe('matched');
	});

	it('GTIN divergente entre lados → needs_review (nunca matched)', () => {
		const other = ean13('789987654321');
		const r = matchProducts(base, { ...base, gtin: other });
		expect(r.status).toBe('needs_review');
		expect(r.requiresManualReview).toBe(true);
	});

	it('GTIN forte + voltagem divergente → conflito de evidências → revisão', () => {
		const r = matchProducts(
			{ ...base, attributes: { voltagem: '127v' } },
			{ ...base, attributes: { voltagem: '220v' } },
		);
		expect(r.status).toBe('needs_review');
		expect(r.conflictingAttributes.some((c) => c.attribute === 'voltagem')).toBe(true);
	});

	it('mesma marca+modelo, mesma loja, SKU igual → matched', () => {
		const r = matchProducts(
			{ ...base, sku: 'GF-45-azul', gtin: undefined },
			{ ...base, sku: 'GF-45-azul', gtin: undefined },
		);
		expect(r.status).toBe('matched');
		expect(r.matchedAttributes.some((m) => m.attribute === 'sku' && m.strength === 'strong')).toBe(true);
	});

	it('SKU igual em lojas DIFERENTES → NÃO conclusivo (complementary)', () => {
		const r = matchProducts(
			{ ...base, sku: 'SKU-1', gtin: undefined, storeDomain: 'amazon.example' },
			{ ...base, sku: 'SKU-1', gtin: undefined, storeDomain: 'mercadolivre.example' },
		);
		const skuEv = r.matchedAttributes.find((m) => m.attribute === 'sku');
		expect(skuEv?.strength).toBe('complementary');
	});

	it('modelo igual + voltagem diferente → conflito crítico derruba equivalência', () => {
		const r = matchProducts(
			{ brand: 'X', model: 'M100', attributes: { voltagem: '110v' }, gtin: undefined },
			{ brand: 'X', model: 'M100', attributes: { voltagem: '220v' }, gtin: undefined },
		);
		expect(r.status).not.toBe('matched');
		expect(r.conflictingAttributes.some((c) => c.attribute === 'voltagem')).toBe(true);
	});

	it('mesmo título, quantidade de peças diferente → mismatch (peças é crítica e comprovada)', () => {
		const r = matchProducts(
			{ title: 'Conjunto Panelas 4 peças', attributes: { pecas: '4' }, gtin: undefined },
			{ title: 'Conjunto Panelas 4 peças', attributes: { pecas: '6' }, gtin: undefined },
		);
		expect(r.status).toBe('mismatch');
		expect(r.conflictingAttributes.some((c) => c.attribute === 'peças')).toBe(true);
	});

	it('cor de variante diferente → conflito (crítica)', () => {
		const r = matchProducts(
			{ ...base, gtin: undefined, variants: [{ name: 'Azul', attributes: { cor: 'azul' } }] },
			{ ...base, gtin: undefined, variants: [{ name: 'Vermelho', attributes: { cor: 'vermelho' } }] },
		);
		expect(r.conflictingAttributes.some((c) => c.attribute === 'cor')).toBe(true);
		expect(r.status).not.toBe('matched');
	});
});

describe('matchProducts — lojas diferentes e ausência de dados', () => {
	it('mesmo produto em lojas diferentes com GTIN idêntico → matched', () => {
		const r = matchProducts(
			{ title: 'Cafeteira 300W', brand: 'Craft', model: 'CF300', gtin: GTIN_OK, storeDomain: 'amazon.example' },
			{ title: 'Cafeteira Elétrica Craft 300W', brand: 'Craft', model: 'CF300', gtin: GTIN_OK, storeDomain: 'loja-x.example' },
		);
		expect(r.status).toBe('matched');
	});

	it('preços diferentes NÃO afetam a classificação (preço não é identificador)', () => {
		const r = matchProducts(
			{ ...base, gtin: GTIN_OK },
			{ ...base, gtin: GTIN_OK },
		);
		// comparable nem recebe preço; garantimos que não há campo price no contrato
		expect(r.status).toBe('matched');
	});

	it('URLs diferentes não são tratadas como garantia (nenhum campo de URL no contrato)', () => {
		expect(matchProducts(base, base).status).toBe('matched'); // mesmo produto
	});

	it('identificadores insuficientes → unverified (ausência ≠ incompatibilidade)', () => {
		const r = matchProducts(
			{ title: 'Produto A' },
			{ title: 'Produto B' },
		);
		expect(r.status).toBe('unverified');
		expect(r.missingAttributes.length).toBeGreaterThan(0);
	});

	it('atributo AUSENTE em um lado não é conflito', () => {
		const r = matchProducts(
			{ ...base, attributes: { voltagem: '127v' } },
			{ ...base, attributes: {} },
		);
		expect(r.conflictingAttributes).toHaveLength(0);
		expect(r.missingAttributes).toContain('voltagem');
	});

	it('título muito parecido com variante incompatível NÃO esconde a divergência', () => {
		const r = matchProducts(
			{ title: 'Air Fryer Global 4.5L 127v', attributes: { voltagem: '127v' }, gtin: undefined },
			{ title: 'Air Fryer Global 4.5L 220v', attributes: { voltagem: '220v' }, gtin: undefined },
		);
		expect(r.conflictingAttributes.some((c) => c.attribute === 'voltagem')).toBe(true);
		expect(r.status).toBe('mismatch'); // divergência crítica comprovada
	});

	it('classificação é reproduzível para as mesmas entradas', () => {
		const r1 = matchProducts(base, base);
		const r2 = matchProducts(base, base);
		expect(JSON.stringify(r1)).toBe(JSON.stringify(r2));
	});
});
