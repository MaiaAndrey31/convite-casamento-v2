/**
 * Normalizador de URLs — §6 da ETAPA 05.
 *
 * - resolve referências relativas contra a origem da página;
 * - só http/https; sem credenciais embutidas;
 * - `compareKey`: remove parâmetros de RASTREAMENTO quando não alteram a
 *   identidade do produto (cor/tamanho/voltagem/variante/modelo/SKU
 *   são preservados — remover esses seria equivalência falsa).
 */

/** Parâmetros de rastreamento/UTM removíveis na compareKey. */
const TRACKING_PARAMS = new Set([
	'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
	'gclid', 'fbclid', 'igshid', 'mc_cid', 'mc_eid', 'ref', 'referrer',
	'src', 'source', 'cmp', 'cmpsrc', 'intcmp', 'affiliate', 'aff',
	'partner', 'campaign', 'coupon', 'srsltid',
]);

/** Parâmetros que identificam a VARIANTE — nunca remover da compareKey. */
const IDENTITY_HINTS = /(cor|color|tamanho|size|voltagem|volt|variant|variante|modelo|model|sku|gtin|ean|v|w|ml|l\b|capacidade)/i;

export interface NormalizedUrl {
	href: string;
	valid: boolean;
}

/** Normaliza uma URL referenciada pela página (pode ser relativa). */
export function normalizeReferencedUrl(raw: string, pageOrigin: string): NormalizedUrl {
	if (typeof raw !== 'string' || raw.trim() === '') return { href: '', valid: false };
	let url: URL;
	try {
		url = new URL(raw.trim(), pageOrigin);
	} catch {
		return { href: '', valid: false };
	}
	if (url.protocol !== 'http:' && url.protocol !== 'https:') return { href: '', valid: false };
	if (url.username !== '' || url.password !== '') return { href: '', valid: false };
	// Normalização básica do WHATWG já happened no construtor; devolve o canônico.
	return { href: url.href, valid: true };
}

/**
 * Chave de comparação entre a URL informada e a final: mesma página de
 * produto após remover rastreamento, preservando identidade de variante.
 */
export function buildCompareKey(url: URL): string {
	const clone = new URL(url.href);
	const kept = new URLSearchParams();
	for (const [key, value] of clone.searchParams) {
		const lower = key.toLowerCase();
		// Identidade de variante SEMPRE preservada; rastreio removido;
		// demais parâmetros (caminho do produto) também preservados.
		if (IDENTITY_HINTS.test(lower) || !TRACKING_PARAMS.has(lower)) {
			kept.append(lower, value);
		}
	}
	clone.search = '';
	for (const [key, value] of [...kept].sort()) {
		clone.searchParams.append(key, value);
	}
	clone.hash = '';
	// Porta padrão fora da chave (80/443 são o mesmo recurso).
	return clone.href.replace(/:80(?=\/|$)/, '').replace(/:443(?=\/|$)/, '');
}
