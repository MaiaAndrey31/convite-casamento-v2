/**
 * URLs públicas seguras (ETAPA 07.2)
 *
 * Links externos de lojas nunca são confiáveis por padrão: o admin pode
 * colar qualquer string. Antes de renderizar, validamos protocolo
 * (http/https), hostname e ausência de credenciais embutidas.
 * `javascript:`, `data:`, `vbscript:` e protocolos relativos são rejeitados.
 */

export function isSafeExternalUrl(value: unknown): value is string {
	if (typeof value !== 'string') return false;
	const trimmed = value.trim();
	if (!trimmed || /[\s\u0000-\u001f\u007f]/.test(trimmed)) return false;
	try {
		const url = new URL(trimmed);
		if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
		if (!url.hostname) return false;
		if (url.username || url.password) return false;
		return true;
	} catch {
		return false;
	}
}

/** Retorna a URL normalizada (href) ou null quando não é segura. */
export function getSafeExternalUrl(value: unknown): string | null {
	if (!isSafeExternalUrl(value)) return null;
	try {
		return new URL(value.trim()).href;
	} catch {
		return null;
	}
}

/** Imagens públicas: mesma regra, mas aceita apenas http/https. */
export function getSafeImageUrl(value: unknown): string | null {
	return getSafeExternalUrl(value);
}
