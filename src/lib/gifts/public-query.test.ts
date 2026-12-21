import { describe, expect, it } from 'vitest';
import { parsePublicGiftQuery, DEFAULT_PUBLIC_GIFT_QUERY } from './public-query';

describe('parsePublicGiftQuery', () => {
	it('defaults quando vazio', () => {
		expect(parsePublicGiftQuery({})).toEqual(DEFAULT_PUBLIC_GIFT_QUERY);
	});

	it('aceita busca, categoria e sort válido', () => {
		const q = parsePublicGiftQuery({ q: ' panelas ', category: 'cozinha', sort: 'priceAsc', page: '2' });
		expect(q.search).toBe('panelas');
		expect(q.category).toBe('cozinha');
		expect(q.sort).toBe('priceAsc');
		expect(q.page).toBe(2);
	});

	it('rejeita sort inválido e pagina fora do intervalo', () => {
		const q = parsePublicGiftQuery({ sort: 'hack', page: '0', pageSize: '999' });
		expect(q.sort).toBe('featured');
		expect(q.page).toBe(1);
		expect(q.pageSize).toBe(60);
	});

	it('booleans só aceitam 1/true', () => {
		expect(parsePublicGiftQuery({ onlyAvailable: '1' }).onlyAvailable).toBe(true);
		expect(parsePublicGiftQuery({ onlyAvailable: 'yes' }).onlyAvailable).toBe(false);
	});
});
