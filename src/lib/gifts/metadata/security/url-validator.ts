/**
 * Validador de URLs — camada 1 da proteção SSRF (ETAPA 05, bloco 05.2)
 *
 * Toda URL recebida é entrada NÃO CONFIÁVEL. Regras:
 * - apenas http/https (file:, ftp:, data:, javascript:, gopher:, blob:…
 *   são rejeitados antes de qualquer parsing de rede);
 * - credenciais embutidas (user:pass@host) são rejeitadas;
 * - apenas portas 80/443 (ou ausentes).
 *
 * NÃO toca a rede. A validação de endereços (DNS/IP) é do dns-resolver
 * e ip-classifier — esta camada é apenas a porta de entrada.
 */

import { metadataError } from '../errors';

/** Portas autorizadas (vazia = porta padrão do protocolo). */
const ALLOWED_PORTS = new Set(['', '80', '443']);

export interface ValidatedUrl {
	url: URL;
	protocol: 'http:' | 'https:';
	hostname: string;
	/** Porta efetiva após normalização ('' = padrão). */
	port: string;
}

/** Valida uma URL informada (entrada do admin ou Location de redirect). */
export function validatePublicHttpUrl(raw: string): ValidatedUrl {
	if (typeof raw !== 'string' || raw.trim() === '') {
		metadataError('INVALID_URL', 'URL vazia ou inválida.');
	}
	const trimmed = raw.trim();
	// URL() é tolerante com caracteres de controle; rejeita o vazio disso.
	if (/[\u0000-\u001f]/.test(trimmed)) {
		metadataError('INVALID_URL', 'URL contém caracteres de controle.');
	}

	let url: URL;
	try {
		url = new URL(trimmed);
	} catch {
		metadataError('INVALID_URL', 'URL não é uma URL absoluta válida.');
	}

	if (url.protocol !== 'http:' && url.protocol !== 'https:') {
		metadataError('UNSUPPORTED_PROTOCOL', `Protocolo '${url.protocol}' não é permitido (somente http/https).`, {
			protocol: url.protocol,
		});
	}
	if (url.username !== '' || url.password !== '') {
		metadataError('CREDENTIALS_IN_URL', 'URL com credenciais embutidas não é permitida.');
	}
	if (!ALLOWED_PORTS.has(url.port)) {
		metadataError('PORT_NOT_ALLOWED', `Porta '${url.port}' não é permitida (somente 80/443).`, {
			port: url.port,
		});
	}
	if (url.hostname === '') {
		metadataError('INVALID_URL', 'URL sem hostname.');
	}

	return { url, protocol: url.protocol, hostname: url.hostname, port: url.port };
}

/**
 * Resolve um `Location` de redirecionamento contra a URL atual.
 * O resultado volta a passar por validatePublicHttpUrl em cada salto.
 */
export function resolveRedirectTarget(baseUrl: URL, location: string): URL {
	let resolved: URL;
	try {
		resolved = new URL(location.trim(), baseUrl);
	} catch {
		metadataError('INVALID_URL', 'Redirecionamento com destino inválido.');
	}
	return resolved;
}
