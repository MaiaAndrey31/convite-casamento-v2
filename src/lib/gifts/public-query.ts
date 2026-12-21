/**
 * Query pública de presentes (ETAPA 07.4)
 *
 * Parse puro de searchParams — sem I/O. Valores inválidos caem nos
 * defaults; nunca confia em entrada do cliente para ordenação/página.
 */

import type { PublicSortKey } from './public-catalog';

export interface PublicGiftQuery {
	search: string;
	category: string;
	onlyAvailable: boolean;
	onlyFeatured: boolean;
	sort: PublicSortKey;
	page: number;
	pageSize: number;
}

export const DEFAULT_PUBLIC_GIFT_QUERY: PublicGiftQuery = {
	search: '',
	category: '',
	onlyAvailable: false,
	onlyFeatured: false,
	sort: 'featured',
	page: 1,
	pageSize: 12,
};

const SORT_KEYS: readonly PublicSortKey[] = ['featured', 'title', 'priceAsc', 'priceDesc', 'availability'];

function first(value: string | string[] | undefined): string {
	return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}

function parseBool(value: string | string[] | undefined): boolean {
	return first(value).trim().toLowerCase() === '1' || first(value).trim().toLowerCase() === 'true';
}

function parseIntSafe(value: string | string[] | undefined, fallback: number, min: number, max: number): number {
	const n = Number.parseInt(first(value), 10);
	if (!Number.isFinite(n)) return fallback;
	return Math.min(max, Math.max(min, n));
}

export function parsePublicGiftQuery(
	params: Record<string, string | string[] | undefined>,
): PublicGiftQuery {
	const sortRaw = first(params.sort) as PublicSortKey;
	return {
		search: first(params.q).trim().slice(0, 80),
		category: first(params.category).trim().slice(0, 80),
		onlyAvailable: parseBool(params.onlyAvailable),
		onlyFeatured: parseBool(params.onlyFeatured),
		sort: (SORT_KEYS as readonly string[]).includes(sortRaw) ? sortRaw : 'featured',
		page: parseIntSafe(params.page, 1, 1, 1000),
		pageSize: parseIntSafe(params.pageSize, 12, 1, 60),
	};
}
