/**
 * Serviço de importação administrativa — bloco 05.4 (§2–§7).
 *
 * Fluxo (ordem OBRIGATÓRIA):
 *   1. autorização (callback injetado — requireAdminSession/validação
 *      de convidado; AVALIDA MESMO COM CACHE HIT);
 *   2. validação da entrada (validatePublicHttpUrl — camada 05.2);
 *   3. limites de utilização (identidade + domínio);
 *   4. cache (LRU + TTL por resultado; Authorization ANTES);
 *   5. single-flight (10 chamadas simultâneas ⇒ 1 requisição externa);
 *   6. extração EXCLUSIVAMENTE pela camada segura 05.2 (fetchHtml);
 *   7. normalização/validação (bloco 05.3) → prévia tipada (§3).
 *
 * NUNCA cria presentes/reservas/compras; NUNCA altera disponibilidade;
 * NUNCA retorna stack, HTML bruto ou detalhes de rede.
 */

import { validatePublicHttpUrl } from './security/url-validator';
import { fetchHtml, type SafeFetchDeps } from './security/safe-http-client';
import { extractProductMetadata } from './extractor';
import {
	createMetadataCache,
	cacheKeyFor,
	cacheableTtl,
	createSingleFlight,
	type MetadataCache,
	type SingleFlight,
} from './cache/metadata-cache';
import { createServiceRateLimiters, type ServiceRateLimiters } from './rate-limit';
import type { ImportPreview, ImportPreviewStatus } from './import-contract';
import type { GiftMetadataErrorCode } from './errors';
import type { ProductMetadataResult } from './types';

/** Erro de domínio já mapeado (sem stack/HTML/IP vazando). */
export class ImportRejectedError extends Error {
	readonly status: ImportPreviewStatus;
	constructor(status: ImportPreviewStatus, message: string) {
		super(message);
		this.name = 'ImportRejectedError';
		this.status = status;
	}
}

export interface ImportServiceDeps {
	/** Valida sessão/identidade. Lança se não autorizado. */
	authorize: () => Promise<string>;
	/** Injetável para testes (05.2 deps: dnsLookup/transport/timeout). */
	safeFetchDeps?: SafeFetchDeps;
	cache?: MetadataCache;
	singleFlight?: SingleFlight<ProductMetadataResult>;
	rateLimiters?: ServiceRateLimiters;
	now?: () => number;
}

const SECURITY_CODES: ReadonlySet<GiftMetadataErrorCode> = new Set([
	'INVALID_URL', 'UNSUPPORTED_PROTOCOL', 'CREDENTIALS_IN_URL', 'PORT_NOT_ALLOWED',
	'BLOCKED_ADDRESS', 'DNS_RESOLUTION_FAILED', 'DNS_ALL_ADDRESSES_BLOCKED',
	'REDIRECT_LIMIT_EXCEEDED', 'TLS_ERROR',
]);

/** Resultado do passo 1 da camada segura para a prévia. */
function toResultStatus(err: unknown): ImportPreviewStatus {
	const code = (err as { code?: GiftMetadataErrorCode })?.code;
	if (code === 'TIMEOUT') return 'timeout';
	if (code === 'RESPONSE_TOO_LARGE') return 'incompatible_response';
	if (code === 'INCOMPATIBLE_CONTENT_TYPE') return 'incompatible_response';
	if (code === 'CONCURRENCY_LIMIT') return 'usage_limited';
	if (code !== undefined && SECURITY_CODES.has(code)) return 'blocked_by_security';
	return 'parse_failed';
}

function previewFromResult(result: ProductMetadataResult, fromCache: boolean): ImportPreview {
	const m = result.metadata;
	const requiresManualReview = result.warnings.some((w) => w.code === 'manual_review_required');
	return {
		status: result.status,
		metadata:
			result.status === 'complete' || result.status === 'partial'
				? {
						title: m.title,
						description: m.description,
						mainImageUrl: m.mainImageUrl,
						additionalImageUrls: m.additionalImageUrls,
						estimatedPriceInCents: m.estimatedPriceInCents,
						currency: m.currency,
						storeName: m.storeName,
						storeDomain: m.storeDomain,
						originalUrl: m.originalUrl,
						finalUrl: m.finalUrl,
						canonicalUrl: m.canonicalUrl,
						brand: m.brand,
						model: m.model,
						sku: m.sku,
						gtin: m.gtin,
						variants: m.variants,
						storeAvailability: m.storeAvailability,
					}
				: undefined,
		fieldSources: result.status === 'complete' || result.status === 'partial' ? result.fieldSources : undefined,
		warnings: result.warnings,
		extractedAt: result.extractedAt,
		fromCache,
		requiresManualReview,
	};
}

export function createImportService(deps: ImportServiceDeps) {
	const cache = deps.cache ?? createMetadataCache({ now: deps.now });
	const flights = deps.singleFlight ?? createSingleFlight<ProductMetadataResult>();
	const limiters = deps.rateLimiters ?? createServiceRateLimiters(deps.now);

	return {
		/**
		 * Importa uma URL → prévia tipada. Lança ImportRejectedError para
		 * falhas que NÃO viram resultado (autorização, limites, URL).
		 */
		async importUrl(rawUrl: string): Promise<ImportPreview> {
			// 1. Autorização PRIMEIRO — vale até para cache hit (§5).
			const identity = await deps.authorize();

			// 2. Validação de entrada (sem rede — camada 05.2).
			let validated;
			try {
				validated = validatePublicHttpUrl(rawUrl);
			} catch {
				throw new ImportRejectedError('blocked_by_security', 'A URL informada não é permitida.');
			}

			// 3. Limites: identidade + domínio externo (§8).
			if (!limiters.admin.allow(`admin:${identity}`) || !limiters.byDomain.allow(`domain:${validated.hostname}`)) {
				throw new ImportRejectedError('usage_limited', 'Limite de utilização excedido; tente novamente mais tarde.');
			}

			// 4. Cache (chave = URL normalizada: rastreio fora, variante dentro).
			const key = cacheKeyFor(validated.url.href);
			if (key) {
				const hit = cache.get(key);
				if (hit) {
					return previewFromResult(hit.result, true);
				}
			}

			// 5. Single-flight: requisições concorrentes da mesma chave ⇒ 1 fetch.
			const flightKey = key ?? `raw:${validated.url.href}`;
			const result = await flights.run(flightKey, async () => {
				let html: string;
				let finalUrl: string;
				try {
					const fetched = await fetchHtml({ url: validated.url.href }, deps.safeFetchDeps);
					html = fetched.html;
					finalUrl = fetched.finalUrl;
				} catch (err) {
					const status = toResultStatus(err);
					if (status === 'timeout' || status === 'incompatible_response' || status === 'usage_limited') {
						throw new ImportRejectedError(status, 'Não foi possível concluir a extração desta URL.');
					}
					// blocked_by_security / parse_failed / rede → resultado tipado (não vaza detalhes).
					const failed: ProductMetadataResult = {
						status,
						metadata: {},
						fieldSources: {},
						warnings: [],
						extractedAt: new Date((deps.now ?? Date.now)()).toISOString(),
					};
					const preview = previewFromResult(failed, false);
					const ttl = cacheableTtl(preview.status);
					if (key && ttl !== undefined) {
						cache.set(key, { result: failed, storedAt: (deps.now ?? Date.now)(), ttlMs: ttl });
					}
					return failed;
				}

				const result = extractProductMetadata({ html, originalUrl: validated.url.href, finalUrl });
				const ttl = cacheableTtl(result.status);
				if (key && ttl !== undefined) {
					cache.set(key, { result, storedAt: (deps.now ?? Date.now)(), ttlMs: ttl });
				}
				return result;
			});

			return previewFromResult(result, false);
		},

		/** Invalidate manual controlada (admin pediu re-extração). */
		invalidate(rawUrl: string): void {
			const key = cacheKeyFor(rawUrl);
			if (key) cache.delete(key);
		},

		/** Exposição para testes: contagens internas. */
		_debug() {
			return { cacheSize: cache.size(), inFlight: flights.inFlightCount() };
		},
	};
}
