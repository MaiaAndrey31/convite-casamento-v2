/**
 * Contrato comum dos extratores de Nível N (JSON-LD, OG, Twitter,
 * microdata, HTML). Cada extrator devolve APENAS o que encontrou —
 * ausência é ausência, nunca chute.
 */

import type { MetadataFieldKey, MetadataSource, MetadataWarning } from '../types';

export interface ExtractorOutput {
	metadata: Partial<Record<MetadataFieldKey, unknown>>;
	sources: Partial<Record<MetadataFieldKey, MetadataSource>>;
	warnings: MetadataWarning[];
}

export function emptyOutput(): ExtractorOutput {
	return { metadata: {}, sources: {}, warnings: [] };
}
