import { describe, expect, it } from 'vitest';
import { filterPublicGifts, sortPublicGifts, paginatePublicGifts, DEFAULT_PUBLIC_FILTERS } from './public-catalog';
import type { PublicGiftDTO } from './public-dto';

function gift(over: Partial<PublicGiftDTO> = {}): PublicGiftDTO {
	return {
		id: 'g1',
		title: 'Jogo de Panelas',
		storeName: 'Loja X',
		categoryId: 'cozinha',
		categoryName: 'Cozinha',
		priceLabel: null,
		featured: false,
		sortOrder: 0,
		availability: { desired: 1, committed: 0, remaining: 1, derived: 'available' },
		...over,
	};
}

describe('filterPublicGifts', () => {
	it('busca por título sem acento', () => {
		const gifts = [gift(), gift({ id: 'g2', title: 'Cafeteira' })];
		expect(filterPublicGifts(gifts, { ...DEFAULT_PUBLIC_FILTERS, search: 'panelas' }).map((g) => g.id)).toEqual(['g1']);
	});
	it('filtra por categoria e disponibilidade', () => {
		const gifts = [
			gift(),
			gift({ id: 'g2', categoryId: 'eletronicos', categoryName: 'Eletrônicos', availability: { desired: 1, committed: 1, remaining: 0, derived: 'fully_fulfilled' } }),
		];
		expect(filterPublicGifts(gifts, { ...DEFAULT_PUBLIC_FILTERS, category: 'Eletronicos' }).map((g) => g.id)).toEqual(['g2']);
		expect(filterPublicGifts(gifts, { ...DEFAULT_PUBLIC_FILTERS, onlyAvailable: true }).map((g) => g.id)).toEqual(['g1']);
	});
	it('preço oculto não entra em filtro de preço', () => {
		const gifts = [gift(), gift({ id: 'g2', estimatedPriceInCents: 10000 })];
		expect(filterPublicGifts(gifts, { ...DEFAULT_PUBLIC_FILTERS, priceMaxCents: 5000 }).map((g) => g.id)).toEqual([]);
	});
});

describe('sortPublicGifts', () => {
	it('featured primeiro, depois sortOrder', () => {
		const gifts = [gift({ id: 'a', sortOrder: 1 }), gift({ id: 'b', featured: true, sortOrder: 9 })];
		expect(sortPublicGifts(gifts, 'featured').map((g) => g.id)).toEqual(['b', 'a']);
	});
	it('preço sem preço por último', () => {
		const gifts = [gift({ id: 'a' }), gift({ id: 'b', estimatedPriceInCents: 5000 })];
		expect(sortPublicGifts(gifts, 'priceAsc').map((g) => g.id)).toEqual(['b', 'a']);
	});
});

describe('paginatePublicGifts', () => {
	it('página fora do intervalo volta ao último', () => {
		const result = paginatePublicGifts([1, 2, 3, 4], 99, 2);
		expect(result.page).toBe(2);
		expect(result.items).toEqual([3, 4]);
	});
});
