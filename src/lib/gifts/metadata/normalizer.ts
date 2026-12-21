/**
 * Normalização/merge determinístico — §5/§6 da ETAPA 05.
 *
 * Recebe as saídas dos extratores em ORDEM DE PRIORIDADE (N1→N4):
 * - primeiro valor encontrado ganha (rastreável em fieldSources);
 * - divergência em campo sensível → warning manual_review_required
 *   (nunca sobrescreve silenciosamente);
 * - todo texto é sanitizado; toda URL é normalizada contra a origem.
 */

import { sanitizeText, LENGTH_LIMITS } from './sanitize';
import { normalizeReferencedUrl } from './url-normalizer';
import type { MetadataFieldKey, MetadataSource, ProductMetadata, MetadataWarning } from './types';
import type { ExtractorOutput } from './extractors/types';

const TEXT_FIELDS: Partial<Record<MetadataFieldKey, number>> = {
	title: LENGTH_LIMITS.title,
	description: LENGTH_LIMITS.description,
	storeName: LENGTH_LIMITS.generic,
	brand: LENGTH_LIMITS.generic,
	model: LENGTH_LIMITS.generic,
	sku: LENGTH_LIMITS.generic,
	gtin: LENGTH_LIMITS.generic,
	storeAvailability: LENGTH_LIMITS.generic,
};

/** Normalização para decidir se títulos um contêm o outro (sufixo de loja). */
function normalizeForContainment(text: string): string {
	return text
		.toLowerCase()
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/[^\p{L}\p{N}\s]/gu, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}

/** Título "X" × título "X — Loja" NÃO é conflito (um contém o outro). */
function titleRelated(a: unknown, b: unknown): boolean {
	if (typeof a !== 'string' || typeof b !== 'string') return false;
	const na = normalizeForContainment(a);
	const nb = normalizeForContainment(b);
	return na === nb || na.includes(nb) || nb.includes(na);
}

const URL_FIELDS: ReadonlySet<MetadataFieldKey> = new Set(['mainImageUrl', 'canonicalUrl']);
/** Campos cuja divergência entre níveis exige revisão manual. */
const CONFLICT_WATCHED: ReadonlySet<MetadataFieldKey> = new Set(['title', 'estimatedPriceInCents', 'gtin', 'sku']);

function sameValue(a: unknown, b: unknown): boolean {
	if (Array.isArray(a) && Array.isArray(b)) return JSON.stringify(a) === JSON.stringify(b);
	return a === b;
}

export interface MergeContext {
	/** Origem da página final (resolve URLs relativas extraídas). */
	pageOrigin: string;
}

export interface MergedMetadata {
	metadata: Partial<ProductMetadata>;
	fieldSources: Partial<Record<MetadataFieldKey, MetadataSource>>;
	warnings: MetadataWarning[];
}

/** Aplica sanitização/normalização de VALOR no campo. */
function normalizeValue(field: MetadataFieldKey, value: unknown, ctx: MergeContext): unknown {
	if (field in TEXT_FIELDS && typeof value === 'string') {
		return sanitizeText(value, TEXT_FIELDS[field] ?? LENGTH_LIMITS.generic);
	}
	if (field === 'additionalImageUrls' && Array.isArray(value)) {
		const seen = new Set<string>();
		const urls: string[] = [];
		for (const raw of value) {
			if (typeof raw !== 'string') continue;
			const n = normalizeReferencedUrl(raw, ctx.pageOrigin);
			if (n.valid && !seen.has(n.href)) {
				seen.add(n.href);
				urls.push(n.href);
			}
		}
		return urls.length > 0 ? urls : undefined;
	}
	if (URL_FIELDS.has(field) && typeof value === 'string') {
		const n = normalizeReferencedUrl(value, ctx.pageOrigin);
		return n.valid ? n.href : undefined;
	}
	return value;
}

export function mergeExtractions(levels: ExtractorOutput[], ctx: MergeContext): MergedMetadata {
	const metadata: Partial<ProductMetadata> = {};
	const fieldSources: Partial<Record<MetadataFieldKey, MetadataSource>> = {};
	const warnings: MetadataWarning[] = [];

	for (const level of levels) {
		for (const w of level.warnings) warnings.push(w);
		for (const [fieldRaw, rawValue] of Object.entries(level.metadata)) {
			const field = fieldRaw as MetadataFieldKey;
			const value = normalizeValue(field, rawValue, ctx);
			if (value === undefined || value === '') continue;
			if (metadata[field] !== undefined) {
				const related = field === 'title' && titleRelated(metadata[field], value);
				if (CONFLICT_WATCHED.has(field) && !sameValue(metadata[field], value) && !related) {
					warnings.push({
						code: 'manual_review_required',
						message: `Valor divergente entre fontes estruturadas para '${field}'; revisão manual necessária.`,
						field,
					});
				}
				continue; // prioridade: primeiro nível ganha
			}
			metadata[field] = value as never;
			fieldSources[field] = level.sources[field] ?? 'html-meta';
		}
	}
	return { metadata, fieldSources, warnings };
}
