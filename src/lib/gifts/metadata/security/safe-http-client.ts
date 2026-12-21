/**
 * Cliente HTTP seguro — bloco 05.2 (parte 2 de 2)
 *
 * Orquestra por SALTO (incluindo cada redirecionamento):
 *   1. validatePublicHttpUrl (protocolo/credenciais/portas);
 *   2. resolveSafeAddresses (DNS all → validação fail closed);
 *   3. transporte pinado (conexão só no IP validado; SNI/TLS originais);
 *   4. limite de tamanho EM STREAM (após descompressão) + content-type.
 *
 * Limites: deadline total 10 s, HTML descomprimido ≤ 3 MiB, redirects
 * ≤ 5, concorrência global ≤ 4. Nada aqui confia em Content-Length.
 */

import { validatePublicHttpUrl, resolveRedirectTarget } from './url-validator';
import { resolveSafeAddresses, defaultDnsLookup, type DnsLookupFn } from './dns-resolver';
import { nodeTransport, readBodyStream, type TransportRequestSpec } from './transport';
import { metadataError, GiftMetadataError } from '../errors';

export const MAX_REDIRECTS = 5;
export const DEFAULT_TIMEOUT_MS = 10_000;
/** 3 MiB — limite sobre o conteúdo JÁ descomprimido. */
export const DEFAULT_MAX_BYTES = 3 * 1024 * 1024;
export const MAX_CONCURRENCY = 4;

let activeRequests = 0;

export interface TransportResponseLike {
	statusCode: number;
	headers: Record<string, string | string[] | undefined>;
	body: NodeJS.ReadableStream;
}

export type TransportSpec = TransportRequestSpec & { url: URL; deadlineAt: number };
export type TransportFn = (spec: TransportSpec) => Promise<TransportResponseLike>;

export interface SafeFetchDeps {
	dnsLookup?: DnsLookupFn;
	transport?: TransportFn;
	/** Override do deadline total (produção usa DEFAULT_TIMEOUT_MS). */
	timeoutMs?: number;
}

export interface SafeFetchResult {
	html: string;
	/** URL final após todos os redirecionamentos validados. */
	finalUrl: string;
	redirects: number;
	responseBytes: number;
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const HTML_CONTENT_TYPES = new Set(['text/html', 'application/xhtml+xml']);

function header(headers: Record<string, string | string[] | undefined>, name: string): string | undefined {
	const value = headers[name.toLowerCase()];
	return Array.isArray(value) ? value[0] : value;
}

function isHtmlContent(contentType: string): boolean {
	return HTML_CONTENT_TYPES.has(contentType.split(';')[0]!.trim().toLowerCase());
}

/** Corrida contra o deadline total (timeout de cada salto = restante). */
async function withDeadline<T>(promise: Promise<T>, deadlineAt: number): Promise<T> {
	const remaining = deadlineAt - Date.now();
	if (remaining <= 0) metadataError('TIMEOUT', 'Tempo limite da operação excedido.');
	let timer: ReturnType<typeof setTimeout> | undefined;
	const guard = new Promise<never>((_, reject) => {
		timer = setTimeout(() => reject(new GiftMetadataError('TIMEOUT', 'Tempo limite da operação excedido.')), remaining);
		timer.unref?.();
	});
	try {
		return await Promise.race([promise, guard]);
	} finally {
		if (timer) clearTimeout(timer);
	}
}

/** Transporte real (produção): IncomingMessage → { statusCode, headers, body }. */
const defaultTransport: TransportFn = async (spec) => {
	const res = await nodeTransport({
		protocol: spec.protocol,
		hostname: spec.hostname,
		port: spec.port,
		path: spec.path,
		pinnedAddress: spec.pinnedAddress,
		timeoutMs: Math.max(1, spec.deadlineAt - Date.now()),
	});
	return { statusCode: res.statusCode ?? 0, headers: res.headers as Record<string, string | string[] | undefined>, body: res };
};

export async function fetchHtml(input: { url: string }, deps: SafeFetchDeps = {}): Promise<SafeFetchResult> {
	if (activeRequests >= MAX_CONCURRENCY) {
		metadataError('CONCURRENCY_LIMIT', 'Limite de requisições simultâneas atingido; tente novamente.');
	}
	activeRequests++;
	try {
		const dnsLookup = deps.dnsLookup ?? defaultDnsLookup;
		const transport = deps.transport ?? defaultTransport;
		const deadlineAt = Date.now() + (deps.timeoutMs ?? DEFAULT_TIMEOUT_MS);

		let current = validatePublicHttpUrl(input.url);
		let redirects = 0;

		for (;;) {
			if (Date.now() > deadlineAt) metadataError('TIMEOUT', 'Tempo limite da operação excedido.');

			const dns = await resolveSafeAddresses(current.hostname, dnsLookup);
			const response = await withDeadline(
				transport({
					url: current.url,
					protocol: current.protocol,
					hostname: current.hostname,
					port: current.port,
					path: `${current.url.pathname}${current.url.search}`,
					pinnedAddress: dns.pinnedAddress,
					timeoutMs: 0,
					deadlineAt,
				}),
				deadlineAt,
			);

			const status = response.statusCode;
			const location = header(response.headers, 'location');
			if (REDIRECT_STATUSES.has(status) && location) {
				response.body.resume(); // descarta corpo do redirect sem acumular
				redirects++;
				if (redirects > MAX_REDIRECTS) {
					metadataError('REDIRECT_LIMIT_EXCEEDED', 'Redirecionamentos em excesso.');
				}
				current = validatePublicHttpUrl(resolveRedirectTarget(current.url, location).href);
				continue;
			}

			const contentType = header(response.headers, 'content-type') ?? '';
			if (!isHtmlContent(contentType)) {
				metadataError('INCOMPATIBLE_CONTENT_TYPE', 'A resposta não é uma página HTML.', { contentType: contentType.slice(0, 80) });
			}
			if (status !== 200) {
				metadataError('NETWORK_ERROR', `A loja respondeu HTTP ${status}.`, { status });
			}

			const body = await readBodyStream(
				response.body,
				header(response.headers, 'content-encoding') ?? '',
				DEFAULT_MAX_BYTES,
			);
			return { html: body.text, finalUrl: current.url.href, redirects, responseBytes: body.bytes };
		}
	} finally {
		activeRequests--;
	}
}
