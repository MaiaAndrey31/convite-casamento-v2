/**
 * Testes — utilitários de listagem administrativa (ETAPA 06.2)
 * Busca normalizada, filtros de publicação/disponibilidade/categoria,
 * ordenações e paginação defensiva (página fora do intervalo).
 */

import { describe, expect, it } from 'vitest';
import { filterGiftRows, sortGiftRows, paginate, DEFAULT_FILTERS } from './admin-list-utils';
import type { GiftRowDTO } from './admin-dto';

function row(id: string, over: Partial<GiftRowDTO> = {}): GiftRowDTO {
	return {
		id, title: `Presente ${id}`, storeName: 'Loja X', categoryName: 'Cozinha',
		currency: 'BRL', desired: 2, available: 2, reserved: 0, purchased: 0, received: 0,
		publicationStatus: 'published', derived: 'available',
		updatedAtISO: '2026-12-18T10:00:00Z', createdAtISO: '2026-12-17T10:00:00Z',
		featured: false, sortOrder: 0, ...over,
	};
}

const ROWS = [
	row('a', { title: 'Jogo de_panelas', estimatedPriceInCents: 15000 }),
	row('b', { title: 'Cafeteira', storeName: 'Magazine', estimatedPriceInCents: 20000, publicationStatus: 'draft' }),
	row('c', { title: 'Manta', available: 0, reserved: 2, derived: 'fully_reserved' }),
	row('d', { title: 'Aspirador', purchased: 2, derived: 'fully_fulfilled' }),
];

describe('filterGiftRows', () => {
	it('busca por título sem acento e com acento (normalização)', () => {
		expect(filterGiftRows(ROWS, { ...DEFAULT_FILTERS, search: 'panelas' }).map((r) => r.id)).toEqual(['a']);
	});
	it('busca por loja', () => {
		expect(filterGiftRows(ROWS, { ...DEFAULT_FILTERS, search: 'magazine' }).map((r) => r.id)).toEqual(['b']);
	});
	it('busca com múltiplas palavras exige todas', () => {
		expect(filterGiftRows(ROWS, { ...DEFAULT_FILTERS, search: 'jogo loja' }).map((r) => r.id)).toEqual(['a']);
	});
	it('filtro de publicação e disponibilidade', () => {
		expect(filterGiftRows(ROWS, { ...DEFAULT_FILTERS, publication: 'draft' }).map((r) => r.id)).toEqual(['b']);
		expect(filterGiftRows(ROWS, { ...DEFAULT_FILTERS, availability: 'available' }).map((r) => r.id)).toEqual(['a', 'b', 'd']);
		expect(filterGiftRows(ROWS, { ...DEFAULT_FILTERS, availability: 'fulfilled' }).map((r) => r.id)).toEqual(['d']);
	});
	it('faixa de preço: sem preço informado fica FORA do filtro de preço', () => {
		const kept = filterGiftRows(ROWS, { ...DEFAULT_FILTERS, priceMaxCents: 16000 });
		expect(kept.map((r) => r.id)).toEqual(['a']);
	});
	it('faixa mínima exclui abaixo do piso e sem preço', () => {
		const kept = filterGiftRows(ROWS, { ...DEFAULT_FILTERS, priceMinCents: 20000 });
		expect(kept.map((r) => r.id)).toEqual(['b']);
	});
});

describe('sortGiftRows / paginate', () => {
	it('ordena por preço com ausentes por último', () => {
		const ids = sortGiftRows(ROWS, 'priceAsc').map((r) => r.id);
		expect(ids).toEqual(['a', 'b', 'c', 'd']); // c e d sem preço ficam ao final
	});
	it('paginação defensiva: página além do fim volta ao último', () => {
		const p = paginate(ROWS, 99, 2);
		expect(p.page).toBe(2);
		expect(p.totalPages).toBe(2);
		expect(p.items).toHaveLength(2);
	});
	it('paginação de lista vazia tem 1 página', () => {
		const p = paginate([], 1, 24);
		expect(p.totalPages).toBe(1);
		expect(p.items).toEqual([]);
	});
});