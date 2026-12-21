/**
 * Extrator Nível 4 — microdata (itemprop), herdado de schemas.org.
 * Ofertas ficam em escopo próprio (itemtype Offer), tratado junto.
 */

import { parsePriceString } from '../price-normalizer';
import type { ParsedDocument } from '../parser';
import { emptyOutput, type ExtractorOutput } from './types';

export function extractMicrodata(doc: ParsedDocument): ExtractorOutput {
	const out = emptyOutput();
	const findProp = (item: { props: Array<{ prop: string; value: string }> }, prop: string): string | undefined =>
		item.props.find((p) => p.prop === prop)?.value;

	const product = doc.microdata.find((i) => (i.itemType ?? '').toLowerCase().includes('product'));
	const offer = doc.microdata.find((i) => (i.itemType ?? '').toLowerCase().includes('offer'));

	const set = (key: keyof import('../types').ProductMetadata, value: string | number | undefined, source: 'microdata'): void => {
		if (value === undefined || value === '') return;
		if (out.metadata[key] !== undefined) return;
		out.metadata[key] = value;
		out.sources[key] = source;
	};

	if (product) {
		set('title', findProp(product, 'name'), 'microdata');
		set('description', findProp(product, 'description'), 'microdata');
		set('mainImageUrl', findProp(product, 'image'), 'microdata');
		set('sku', findProp(product, 'sku'), 'microdata');
		set('brand', findProp(product, 'brand'), 'microdata');
	}
	if (offer) {
		const price = findProp(offer, 'price');
		const currency = (findProp(offer, 'priceCurrency') ?? 'BRL').toUpperCase();
		if (price !== undefined) {
			if (currency !== 'BRL') {
				out.warnings.push({ code: 'unsupported_currency', message: `Moeda '${currency}' não suportada.`, field: 'estimatedPriceInCents' });
			} else {
				const cents = parsePriceString(price, 'BRL');
				if (cents !== undefined) {
					set('estimatedPriceInCents', cents, 'microdata');
					set('currency', 'BRL', 'microdata');
				}
			}
		}
	}
	return out;
}
