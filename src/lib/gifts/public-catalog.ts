/**
 * Catálogo público — filtros e ordenação (ETAPA 07.2)
 *
 * Funções PURAS sobre DTOs públicos. Nunca recebem dados administrativos
 * (preço oculto não filtra nem ordena). Busca normalizada por acentos.
 */

import type { PublicGiftDTO } from './public-dto';

export type PublicSortKey = 'featured' | 'title' | 'priceAsc' | 'priceDesc' | 'availability';

export interface PublicCatalogFilters {
	search: string;
	category: string;
	onlyAvailable: boolean;
	onlyFeatured: boolean;
	priceMaxCents?: number;
	priceMinCents?: number;
}

export const DEFAULT_PUBLIC_FILTERS: PublicCatalogFilters = {
	search: '',
	category: '',
	onlyAvailable: false,
	onlyFeatured: false,
};

function normalizeTerm(value: string): string {
	return value
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.trim();
}

export function filterPublicGifts(
	gifts: PublicGiftDTO[],
	filters: PublicCatalogFilters,
): PublicGiftDTO[] {
	const term = normalizeTerm(filters.search);
	const category = normalizeTerm(filters.category);
	return gifts.filter((gift) => {
		if (term) {
			const haystack = normalizeTerm(`${gift.title} ${gift.storeName} ${gift.categoryName ?? ''}`);
			if (!term.split(/\s+/).every((word) => haystack.includes(word))) return false;
		}
		if (category && normalizeTerm(gift.categoryName ?? gift.categoryId) !== category) return false;
		if (filters.onlyAvailable && gift.availability.remaining <= 0) return false;
		if (filters.onlyFeatured && !gift.featured) return false;
		if (filters.priceMaxCents !== undefined) {
			if (gift.estimatedPriceInCents === undefined || gift.estimatedPriceInCents > filters.priceMaxCents) {
				return false;
			}
		}
		if (filters.priceMinCents !== undefined) {
			if (gift.estimatedPriceInCents === undefined || gift.estimatedPriceInCents < filters.priceMinCents) {
				return false;
			}
		}
		return true;
	});
}

export function sortPublicGifts(gifts: PublicGiftDTO[], key: PublicSortKey): PublicGiftDTO[] {
	const sorted = [...gifts];
	switch (key) {
		case 'title':
			return sorted.sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));
		case 'priceAsc':
			return sorted.sort(
				(a, b) => (a.estimatedPriceInCents ?? Infinity) - (b.estimatedPriceInCents ?? Infinity),
			);
		case 'priceDesc':
			return sorted.sort(
				(a, b) => (b.estimatedPriceInCents ?? Infinity) - (a.estimatedPriceInCents ?? Infinity),
			);
		case 'availability':
			return sorted.sort((a, b) => a.availability.remaining - b.availability.remaining);
		case 'featured':
		default:
			return sorted.sort((a, b) => {
				if (a.featured !== b.featured) return a.featured ? -1 : 1;
				if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
				return a.title.localeCompare(b.title, 'pt-BR');
			});
	}
}

export function paginatePublicGifts<T>(
	items: T[],
	page: number,
	pageSize: number,
): { items: T[]; page: number; totalPages: number; total: number } {
	const safePageSize = Math.max(1, Math.floor(pageSize) || 1);
	const totalPages = Math.max(1, Math.ceil(items.length / safePageSize));
	const safePage = Math.min(Math.max(1, Math.floor(page) || 1), totalPages);
	return {
		items: items.slice((safePage - 1) * safePageSize, safePage * safePageSize),
		page: safePage,
		totalPages,
		total: items.length,
	};
}
