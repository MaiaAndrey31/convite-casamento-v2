/**
 * Extrator Nível 2 — Open Graph (+ product:price:* do Facebook Catalog).
 */

import { parsePriceString } from '../price-normalizer';
import type { ParsedDocument } from '../parser';
import { emptyOutput, type ExtractorOutput } from './types';

export function extractOpenGraph(doc: ParsedDocument): ExtractorOutput {
	const out = emptyOutput();
	const metas = doc.metas.filter((m) => m.attr === 'property');
	const find = (key: string): string | undefined => metas.find((m) => m.key === key)?.content;
	const findAll = (key: string): string[] => metas.filter((m) => m.key === key).map((m) => m.content);
	const set = (key: keyof import('../types').ProductMetadata, value: string | string[] | number | undefined, source: 'open-graph'): void => {
		if (value === undefined || value === '' || (Array.isArray(value) && value.length === 0)) return;
		if (out.metadata[key] !== undefined) return;
		out.metadata[key] = value;
		out.sources[key] = source;
	};

	set('title', find('og:title'), 'open-graph');
	set('description', find('og:description'), 'open-graph');
	const images = findAll('og:image');
	set('mainImageUrl', images[0], 'open-graph');
	if (images.length > 1) set('additionalImageUrls', images.slice(1), 'open-graph');
	set('storeName', find('og:site_name'), 'open-graph');
	set('canonicalUrl', find('og:url'), 'open-graph');

	const amount = find('product:price:amount');
	const currency = (find('product:price:currency') ?? 'BRL').toUpperCase();
	if (amount !== undefined) {
		if (currency !== 'BRL') {
			out.warnings.push({ code: 'unsupported_currency', message: `Moeda '${currency}' não suportada; preço não convertido.`, field: 'estimatedPriceInCents' });
		} else {
			const cents = parsePriceString(amount, 'BRL');
			if (cents !== undefined) {
				set('estimatedPriceInCents', cents, 'open-graph');
				set('currency', 'BRL', 'open-graph');
			} else {
				out.warnings.push({ code: 'ambiguous_price', message: 'Preço Open Graph ambíguo; campo ausente.', field: 'estimatedPriceInCents' });
			}
		}
	}
	return out;
}
