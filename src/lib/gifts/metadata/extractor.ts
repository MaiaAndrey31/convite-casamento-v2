/**
 * Orquestrador do pipeline de extração — §5 da arquitetura.
 *
 * html → parse → extratores N1→N4 (prioridade por campo) → merge
 * determinístico → ProductMetadataResult. Não faz rede (quem busca é a
 * camada segura — bloco 05.2); recebe o HTML já obtido.
 */

import { parseHtml } from './parser';
import { extractJsonLd } from './extractors/json-ld';
import { extractOpenGraph } from './extractors/open-graph';
import { extractTwitterCard } from './extractors/twitter-card';
import { extractMicrodata } from './extractors/microdata';
import { extractHtmlFallback } from './extractors/html-fallback';
import { mergeExtractions } from './normalizer';
import type { MetadataExtractionStatus, ProductMetadataResult } from './types';

/** Marcadores de bloqueio da loja (CAPTCHA/bot walls) — heurística conservadora. */
const STORE_BLOCKED_PATTERNS = /attention required|access denied|verifica[çc][aã]o de seguran[çc]a|n[aã]o [eé] um rob[ôo]|captcha/i;

export interface ExtractInput {
	/** HTML já obtido pela camada segura (05.2). */
	html: string;
	/** URL informada pelo admin. */
	originalUrl: string;
	/** URL final após redirecionamentos validados. */
	finalUrl: string;
}

export function extractProductMetadata(input: ExtractInput): ProductMetadataResult {
	const startedAt = Date.now();
	const base = {
		extractedAt: new Date(startedAt).toISOString(),
		timings: { totalMs: 0, redirects: 0 },
	};
	const origin = (() => {
		try {
			return new URL(input.finalUrl).origin;
		} catch {
			return 'https://invalid.example';
		}
	})();

	const doc = parseHtml(input.html);

	// Loja bloqueante (CAPTCHA): não há metadados de produto.
	const blockedText = `${doc.title ?? ''} ${doc.metas.find((m) => m.key === 'description')?.content ?? ''}`;
	if (STORE_BLOCKED_PATTERNS.test(blockedText)) {
		return { status: 'store_blocked', metadata: {}, fieldSources: {}, warnings: [], extractedAt: base.extractedAt, timings: { ...base.timings, totalMs: Date.now() - startedAt } };
	}

	// Pipeline por prioridade de campo: N1 JSON-LD → N2 OG → N3 Twitter → N4.
	const levels = [extractJsonLd(doc), extractOpenGraph(doc), extractTwitterCard(doc), extractMicrodata(doc), extractHtmlFallback(doc)];
	const merged = mergeExtractions(levels, { pageOrigin: origin });

	const meta = merged.metadata;
	// Contexto da requisição (sempre presente, mesmo sem estrutura).
	meta.originalUrl = input.originalUrl;
	meta.finalUrl = input.finalUrl;
	try {
		meta.storeDomain = new URL(input.finalUrl).hostname;
	} catch {
		// mantém ausente
	}

	// Status considera APENAS campos extraídos (contexto não conta).
	const extractedKeys = (Object.keys(meta) as string[]).filter(
		(k) => k !== 'originalUrl' && k !== 'finalUrl' && k !== 'storeDomain',
	);
	let status: MetadataExtractionStatus;
	if (meta.title !== undefined && meta.estimatedPriceInCents !== undefined) status = 'complete';
	else if (extractedKeys.length > 0) status = 'partial';
	else status = 'unavailable';

	return {
		status,
		metadata: meta,
		fieldSources: merged.fieldSources,
		warnings: merged.warnings,
		extractedAt: base.extractedAt,
		timings: { ...base.timings, totalMs: Date.now() - startedAt },
	};
}
