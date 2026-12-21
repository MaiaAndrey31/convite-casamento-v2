/**
 * Contrato de importação administrativa — bloco 05.4 (§2/§3).
 *
 * A importação produz uma PRÉVIA tipada para o administrador revisar.
 * Nunca cria presentes, reservas ou compras; nunca altera
 * disponibilidade; nunca publica automaticamente. A persistência é
 * etapa posterior, com merge explícito por campo (merge.ts).
 */

import type { GiftProductMatchStatus } from '../types';
import type { MetadataExtractionStatus, MetadataFieldKey, MetadataSource, MetadataWarning, ProductVariantMetadata } from './types';

/** Estado da prévia — superset dos estados de extração + limites de uso. */
export type ImportPreviewStatus =
	| 'complete'
	| 'partial'
	| 'unavailable'
	| 'blocked_by_security'
	| 'timeout'
	| 'store_blocked'
	| 'incompatible_response'
	| 'parse_failed'
	| 'usage_limited';

/** Prévia sanitizada: SOMENTE campos de produto; sem HTML, sem stack, sem IPs. */
export interface ImportPreview {
	status: ImportPreviewStatus;
	/** Presente apenas quando status ∈ {complete, partial}. */
	metadata?: {
		title?: string;
		description?: string;
		mainImageUrl?: string;
		additionalImageUrls?: string[];
		estimatedPriceInCents?: number;
		currency?: string;
		storeName?: string;
		storeDomain?: string;
		originalUrl?: string;
		finalUrl?: string;
		canonicalUrl?: string;
		brand?: string;
		model?: string;
		sku?: string;
		gtin?: string;
		variants?: ProductVariantMetadata[];
		storeAvailability?: string;
	};
	/** Origem por campo (rastreabilidade para a futura UI). */
	fieldSources?: Partial<Record<MetadataFieldKey, MetadataSource>>;
	warnings: MetadataWarning[];
	/** Momento ORIGINAL da extração (sobrevive a cache hit). */
	extractedAt: string;
	/** true quando o resultado veio do cache. */
	fromCache: boolean;
	/** true quando revisões manuais são necessárias (conflitos/ambiguidades). */
	requiresManualReview: boolean;
}

/** Mapeia o estado da extração para o contrato da prévia. */
export function extractionStatusToPreview(s: MetadataExtractionStatus): ImportPreviewStatus {
	return s; // 1:1 — estados preservados do bloco 05.3
}

/** Re-exporta o status de comparação do domínio (ETAPA 04) para o matcher. */
export type { GiftProductMatchStatus };
