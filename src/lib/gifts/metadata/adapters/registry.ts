/**
 * Registro de adaptadores por loja — extensível, VAZIO por padrão.
 *
 * Política (§5/§11.5): adaptador específico de loja só entra com
 * EVIDÊNCIA comprovada (fixture real documentada). Sem navegador
 * headless, sem scraping pago, sem bypass de CAPTCHA. Enquanto vazio,
 * o pipeline genérico (N1→N4) resolve tudo.
 */

import type { ParsedDocument } from '../parser';
import type { ExtractorOutput } from '../extractors/types';

export interface StoreAdapter {
	/** Domínio (hostname) que o adaptador cobre. */
	domain: string;
	/** Extrai metadados; devolve vazio se não reconhecer a página. */
	extract(doc: ParsedDocument, storeDomain: string): ExtractorOutput;
}

const adapters = new Map<string, StoreAdapter>();

export function registerAdapter(adapter: StoreAdapter): void {
	if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(adapter.domain)) return; // hostname plausível
	adapters.set(adapter.domain.toLowerCase(), adapter);
}

/** Aplica o adaptador do domínio (se registrado); senão, nada. */
export function applyAdapters(doc: ParsedDocument, storeDomain: string): ExtractorOutput[] {
	const adapter = adapters.get(storeDomain.toLowerCase());
	return adapter ? [adapter.extract(doc, storeDomain)] : [];
}

/** Quantidade registrada (testes/observabilidade). */
export function adapterCount(): number {
	return adapters.size;
}
