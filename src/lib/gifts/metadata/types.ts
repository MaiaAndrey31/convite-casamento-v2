/**
 * Contratos de Metadados de Produtos — ETAPA 05
 *
 * Tipos puros (sem dependências de rede/DOM/React). Todo campo é
 * OPCIONAL: dados ausentes NÃO são inventados (preço desconhecido =
 * campo ausente, nunca 0 — mesma invariante I4 do domínio).
 */

/** Origem de cada informação extraída (rastreabilidade por campo). */
export type MetadataSource =
	| 'json-ld'
	| 'open-graph'
	| 'twitter-card'
	| 'microdata'
	| 'html-meta'
	| 'store-adapter';

/** Variante de produto (cor, voltagem, tamanho…) conforme declarada. */
export interface ProductVariantMetadata {
	name?: string;
	sku?: string;
	gtin?: string;
	/** Atributos declarados (ex.: voltagem: "127v", cor: "azul"). */
	attributes?: Record<string, string>;
}

/**
 * Metadados de produto. Campos ausentes = não encontrados (nunca
 * preenchidos por heurística de baixa qualidade).
 */
export interface ProductMetadata {
	title?: string;
	description?: string;
	mainImageUrl?: string;
	additionalImageUrls?: string[];
	/** Inteiro em centavos. Ausente = preço desconhecido (nunca 0). */
	estimatedPriceInCents?: number;
	/** Moeda declarada; o domínio suporta apenas 'BRL' nesta etapa. */
	currency?: string;
	storeName?: string;
	storeDomain?: string;
	/** URL originalmente informada pelo admin. */
	originalUrl?: string;
	/** URL final após redirecionamentos (validados). */
	finalUrl?: string;
	/** URL canônica DECLARADA pela página (não re-requestada automaticamente). */
	canonicalUrl?: string;
	brand?: string;
	model?: string;
	sku?: string;
	/** GTIN/EAN/UPC/ISBN conforme declarado. */
	gtin?: string;
	productId?: string;
	variants?: ProductVariantMetadata[];
	/** Disponibilidade DECLARADA pela loja (texto/enum simples). */
	storeAvailability?: string;
	/** → Gift.metadataSource */
	metadataSource?: string;
	/** → Gift.metadataFetchedAt */
	metadataFetchedAt?: Date;
}

export type MetadataFieldKey = keyof ProductMetadata;

/** Situação global da extração (contrato §14 da ETAPA 05). */
export type MetadataExtractionStatus =
	| 'complete'
	| 'partial'
	| 'unavailable'
	| 'blocked_by_security'
	| 'timeout'
	| 'store_blocked'
	| 'incompatible_response'
	| 'parse_failed';

/** Aviso não bloqueante: conflito, ambiguidade ou revisão manual. */
export interface MetadataWarning {
	code: string;
	message: string;
	field?: MetadataFieldKey;
}

/** Métricas técnicas internas (nunca expõem stack traces ou IPs). */
export interface MetadataTimings {
	totalMs: number;
	dnsMs?: number;
	responseMs?: number;
	parseMs?: number;
	normalizeMs?: number;
	redirects: number;
	responseBytes?: number;
	cache?: 'hit' | 'miss';
}

/** Resultado tipado da extração — único produto do pipeline. */
export interface ProductMetadataResult {
	status: MetadataExtractionStatus;
	metadata: Partial<ProductMetadata>;
	fieldSources: Partial<Record<MetadataFieldKey, MetadataSource>>;
	warnings: MetadataWarning[];
	/** ISO 8601 (UTC). */
	extractedAt: string;
	timings?: MetadataTimings;
}
