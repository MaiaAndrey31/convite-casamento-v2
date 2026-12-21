/**
 * Extrator Nível 1 — Schema.org JSON-LD (Product/ProductGroup/Offer).
 *
 * Regras:
 * - blocos ItemList (recomendações) são IGNORADOS como produto principal;
 * - ofertas referenciadas por @id são resolvidas dentro do @graph;
 * - AggregateOffer (faixa) → preço AUSENTE + warning (ambíguo);
 * - preço só com moeda BRL (sem conversão cambial).
 */

import { parsePriceString } from '../price-normalizer';
import type { ParsedDocument } from '../parser';
import type { MetadataFieldKey, MetadataSource } from '../types';
import { emptyOutput, type ExtractorOutput } from './types';

type Json = Record<string, unknown> | unknown[];

const PRODUCT_TYPES = new Set(['product', 'productgroup']);

function typesOf(node: unknown): string[] {
	if (typeof node !== 'object' || node === null) return [];
	const t = (node as Record<string, unknown>)['@type'];
	const list = Array.isArray(t) ? t : [t];
	return list.filter((x): x is string => typeof x === 'string').map((x) => x.toLowerCase().replace(/^https?:\/\/schema\.org\//, ''));
}

function str(v: unknown): string | undefined {
	return typeof v === 'string' && v.trim() !== '' ? v : undefined;
}

function firstString(v: unknown): string | undefined {
	if (typeof v === 'string') return v;
	if (Array.isArray(v)) return v.find((x) => typeof x === 'string') as string | undefined;
	if (typeof v === 'object' && v !== null) {
		const name = (v as Record<string, unknown>)['name'];
		return typeof name === 'string' ? name : undefined;
	}
	return undefined;
}

/** Coleta nós de um bloco (raiz, @graph, array). Retorna também mapa @id. */
function collectNodes(block: Json): { nodes: Json[]; idMap: Map<string, Json> } {
	const nodes: Json[] = [];
	const idMap = new Map<string, Json>();
	const visit = (n: unknown): void => {
		if (Array.isArray(n)) {
			for (const item of n) visit(item);
			return;
		}
		if (typeof n !== 'object' || n === null) return;
		const obj = n as Record<string, unknown>;
		nodes.push(obj);
		if (typeof obj['@id'] === 'string') idMap.set(obj['@id'], obj);
		if (Array.isArray(obj['@graph'])) visit(obj['@graph']);
	};
	visit(block);
	return { nodes, idMap };
}

function resolveOffer(raw: unknown, idMap: Map<string, Json>): unknown {
	const target = typeof raw === 'object' && raw !== null ? raw : null;
	if (target && typeof (target as Record<string, unknown>)['@id'] === 'string' && !typesOf(target).some((t) => t.includes('offer'))) {
		return idMap.get((target as Record<string, unknown>)['@id'] as string) ?? target;
	}
	return target;
}

export function extractJsonLd(doc: ParsedDocument): ExtractorOutput {
	const out = emptyOutput();
	const set = (key: MetadataFieldKey, value: unknown, source: MetadataSource): void => {
		if (value === undefined || value === null || value === '') return;
		if (out.metadata[key] !== undefined) return; // primeiro ganha dentro do nível
		out.metadata[key] = value;
		out.sources[key] = source;
	};
	const S: MetadataSource = 'json-ld';
	const warn = (code: string, message: string, field?: MetadataFieldKey): void => {
		out.warnings.push({ code, message, field });
	};

	for (const blockText of doc.jsonLdBlocks) {
		let block: Json;
		try {
			block = JSON.parse(blockText) as Json;
		} catch {
			warn('json_ld_invalid', 'Bloco JSON-LD inválido (não é JSON).');
			continue;
		}
		const { nodes, idMap } = collectNodes(block);
		const rootTypes = typesOf(Array.isArray(block) ? block[0] : block);
		if (rootTypes.some((t) => t === 'itemlist')) continue; // recomendações: não é produto

		const product = nodes.find((n) => typesOf(n).some((t) => PRODUCT_TYPES.has(t)));
		if (!product) continue;
		const p = product as Record<string, unknown>;

		set('title', firstString(p['name']), S);
		set('description', str(p['description']), S);
		const images = Array.isArray(p['image']) ? p['image'].filter((x): x is string => typeof x === 'string') : str(p['image']) ? [p['image'] as string] : [];
		if (images.length > 0) {
			out.metadata['mainImageUrl'] = images[0];
			out.sources['mainImageUrl'] = S;
			if (images.length > 1) {
				out.metadata['additionalImageUrls'] = images.slice(1);
				out.sources['additionalImageUrls'] = S;
			}
		}
		set('sku', str(p['sku']), S);
		set('gtin', str(p['gtin13']) ?? str(p['gtin']) ?? str(p['gtin14']) ?? str(p['gtin8']) ?? str(p['ean']), S);
		set('brand', firstString(p['brand']), S);
		set('model', str(p['model']), S);
		set('productId', str(p['productID']) ?? str(p['sku']), S);

		// Variantes (ProductGroup)
		if (Array.isArray(p['hasVariant']) && typesOf(product).includes('productgroup')) {
			const variants = p['hasVariant']
				.filter((v) => typeof v === 'object' && v !== null)
				.map((v) => {
					const o = v as Record<string, unknown>;
					return {
						name: str(o['name']),
						sku: str(o['sku']),
						gtin: str(o['gtin13']) ?? str(o['gtin']),
					};
				});
			if (variants.length > 0) {
				out.metadata['variants'] = variants;
				out.sources['variants'] = S;
			}
		}

		// Ofertas
		const offersRaw = Array.isArray(p['offers']) ? p['offers'][0] : p['offers'];
		const offer = resolveOffer(offersRaw, idMap);
		if (typeof offer === 'object' && offer !== null) {
			const o = offer as Record<string, unknown>;
			const oTypes = typesOf(offer);
			const currency = str(o['priceCurrency'])?.toUpperCase();
			if (oTypes.includes('aggregateoffer')) {
				warn('ambiguous_price_range', 'Oferta agregada (faixa de preços): preço não interpretado.', 'estimatedPriceInCents');
			} else if (currency !== undefined && currency !== 'BRL') {
				warn('unsupported_currency', `Moeda '${currency}' não é suportada; preço não convertido.`, 'estimatedPriceInCents');
			} else {
				const cents = parsePriceString(String(o['price'] ?? ''), currency ?? 'BRL');
				if (cents !== undefined) {
					set('estimatedPriceInCents', cents, S);
					set('currency', 'BRL', S);
				} else if (o['price'] !== undefined) {
					warn('ambiguous_price', 'Preço ambíguo ou ilegível; campo ausente.', 'estimatedPriceInCents');
				}
			}
			if (str(o['availability'])) {
				const avail = str(o['availability'])!.replace(/^https?:\/\/schema\.org\//, '').split('/').pop();
				set('storeAvailability', avail, S);
			}
		}
		break; // primeiro produto válido do primeiro bloco válido
	}

	return out;
}
