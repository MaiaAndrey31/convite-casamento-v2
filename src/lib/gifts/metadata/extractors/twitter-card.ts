/**
 * Extrator Nível 3 — Twitter Cards (meta name="twitter:*").
 */

import type { ParsedDocument } from '../parser';
import { emptyOutput, type ExtractorOutput } from './types';

export function extractTwitterCard(doc: ParsedDocument): ExtractorOutput {
	const out = emptyOutput();
	const find = (key: string): string | undefined =>
		doc.metas.find((m) => m.attr === 'name' && m.key === key)?.content;
	const set = (key: keyof import('../types').ProductMetadata, value: string | undefined, source: 'twitter-card'): void => {
		if (value === undefined || value === '') return;
		if (out.metadata[key] !== undefined) return;
		out.metadata[key] = value;
		out.sources[key] = source;
	};

	set('title', find('twitter:title'), 'twitter-card');
	set('description', find('twitter:description'), 'twitter-card');
	set('mainImageUrl', find('twitter:image'), 'twitter-card');
	return out;
}
