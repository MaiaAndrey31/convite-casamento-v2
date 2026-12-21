/**
 * Filtros, busca e ordenação da listagem administrativa (ETAPA 06.2)
 *
 * Funções PURAS aplicadas em memória sobre o catálogo do evento (dezenas
 * de presentes — sem N+1, sem consulta extra). Paginação também em memória
 * (o catálogo cabe em uma consulta; paginação existe para usabilidade).
 */

import type { GiftRowDTO } from './admin-dto';

export type PublicationFilter = 'all' | 'published' | 'draft' | 'archived';
export type AvailabilityFilter = 'all' | 'available' | 'reserved' | 'fulfilled';
export type SortKey = 'title' | 'createdAt' | 'updatedAt' | 'priceAsc' | 'priceDesc' | 'order' | 'availability';

export interface ListFilters {
	search: string;
	publication: PublicationFilter;
	availability: AvailabilityFilter;
	/** Nome da categoria ('' = todas) — GiftRowDTO carrega o nome. */
	category: string;
	priceMaxCents?: number;
	priceMinCents?: number;
}

export const DEFAULT_FILTERS: ListFilters = {
	search: '',
	publication: 'all',
	availability: 'all',
	category: '',
};

/** Busca por título, loja e categoria (case/acentos normalizados). */
function matchesSearch(row: GiftRowDTO, term: string): boolean {
	if (!term) return true;
	const haystack = `${row.title} ${row.storeName} ${row.categoryName}`
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase();
	return term
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.split(/\s+/)
		.every((word) => haystack.includes(word));
}

export function filterGiftRows(rows: GiftRowDTO[], filters: ListFilters): GiftRowDTO[] {
	return rows.filter((row) => {
		if (!matchesSearch(row, filters.search.trim())) return false;
		if (filters.publication !== 'all' && row.publicationStatus !== filters.publication) return false;
		if (filters.category && row.categoryName !== filters.category) return false;
		if (filters.priceMaxCents !== undefined && (row.estimatedPriceInCents ?? Infinity) > filters.priceMaxCents) return false;
		if (filters.priceMinCents !== undefined && (row.estimatedPriceInCents === undefined || row.estimatedPriceInCents < filters.priceMinCents)) return false;
		if (filters.availability === 'available' && row.available <= 0) return false;
		if (filters.availability === 'reserved' && row.reserved <= 0) return false;
		if (filters.availability === 'fulfilled' && row.purchased < row.desired) return false;
		return true;
	});
}

export function sortGiftRows(rows: GiftRowDTO[], key: SortKey): GiftRowDTO[] {
	const sorted = [...rows];
	const byTitle = (a: GiftRowDTO, b: GiftRowDTO) => a.title.localeCompare(b.title, 'pt-BR');
	switch (key) {
		case 'title': return sorted.sort(byTitle);
		case 'createdAt': return sorted.sort((a, b) => a.createdAtISO.localeCompare(b.createdAtISO));
		case 'updatedAt': return sorted.sort((a, b) => b.updatedAtISO.localeCompare(a.updatedAtISO));
		case 'priceAsc': return sorted.sort((a, b) => (a.estimatedPriceInCents ?? Infinity) - (b.estimatedPriceInCents ?? Infinity));
		case 'priceDesc': return sorted.sort((a, b) => (b.estimatedPriceInCents ?? Infinity) - (a.estimatedPriceInCents ?? Infinity));
		case 'order': return sorted.sort((a, b) => a.sortOrder - b.sortOrder || byTitle(a, b));
		case 'availability': return sorted.sort((a, b) => a.available - b.available || byTitle(a, b));
		default: return sorted;
	}
}

export function paginate<T>(items: T[], page: number, pageSize: number): { items: T[]; page: number; totalPages: number; total: number } {
	const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
	const safePage = Math.min(Math.max(1, page), totalPages);
	return {
		items: items.slice((safePage - 1) * pageSize, safePage * pageSize),
		page: safePage,
		totalPages,
		total: items.length,
	};
}

export const PAGE_SIZE = 24;