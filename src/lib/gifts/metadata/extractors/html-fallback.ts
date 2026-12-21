/**
 * Extrator Nível 4 — fallback HTML: <title>, meta description, canonical.
 * Último recurso; sempre marcado como 'html-meta'.
 */

import type { ParsedDocument } from '../parser';
import { emptyOutput, type ExtractorOutput } from './types';

export function extractHtmlFallback(doc: ParsedDocument): ExtractorOutput {
	const out = emptyOutput();
	if (doc.title) {
		out.metadata['title'] = doc.title;
		out.sources['title'] = 'html-meta';
	}
	const description = doc.metas.find((m) => m.attr === 'name' && m.key === 'description')?.content;
	if (description) {
		out.metadata['description'] = description;
		out.sources['description'] = 'html-meta';
	}
	if (doc.canonicalUrl) {
		out.metadata['canonicalUrl'] = doc.canonicalUrl;
		out.sources['canonicalUrl'] = 'html-meta';
	}
	return out;
}
