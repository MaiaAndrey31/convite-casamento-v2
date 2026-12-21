/**
 * Transporte HTTP pinado — bloco 05.2 (parte 1 de 2)
 *
 * Camada de REDE pura: nenhuma política de extração vive aqui.
 * - `createPinnedLookup`: lookup customizado que devolve EXCLUSIVAMENTE o
 *   IP já validado — a conexão não pode resolver o domínio de novo
 *   (DNS rebinding impossível). Host/SNI/certificado permanecem do
 *   hostname original; validação TLS nunca é desabilitada.
 * - `readBodyStream`: lê o corpo com limite EM STREAM (bytes contados
 *   após descompressão; não confia em Content-Length).
 */

import http from 'node:http';
import https from 'node:https';
import zlib from 'node:zlib';
import { Readable } from 'node:stream';
import { metadataError } from '../errors';

export const USER_AGENT = 'CasamentoPresentesBot/1.0 (+https://github.com/MaiaAndrey31/convite-casamento-v2)';

export interface PinnedLookupOptions {
	family?: number;
}

/**
 * Constrói a função `lookup` para os módulos http/https: devolve sempre
 * `pinnedAddress` (endereço validado antes da conexão). O hostname é
 * ignorado de propósito — é isso que impede re-resolução.
 */
export function createPinnedLookup(pinnedAddress: string, opts: PinnedLookupOptions = {}) {
	return (_hostname: string, _options: unknown, callback: (err: Error | null, address: string, family: number) => void) => {
		callback(null, pinnedAddress, opts.family ?? 4);
	};
}

export interface TransportRequestSpec {
	protocol: 'http:' | 'https:';
	hostname: string;
	port: string;
	path: string;
	pinnedAddress: string;
	timeoutMs: number;
}

/** Opções puras para os módulos http/https (testáveis sem socket). */
export function buildRequestOptions(spec: TransportRequestSpec) {
	const isTls = spec.protocol === 'https:';
	return {
		protocol: spec.protocol,
		hostname: spec.hostname,
		port: spec.port !== '' ? Number(spec.port) : undefined,
		path: spec.path,
		method: 'GET',
		// Headers mínimos e fixos: NUNCA cookies, tokens ou credenciais (§7.6).
		headers: {
			'User-Agent': USER_AGENT,
			Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5',
			'Accept-Encoding': 'gzip, deflate',
			'Accept-Language': 'pt-BR,pt;q=0.9',
		},
		lookup: createPinnedLookup(spec.pinnedAddress),
		// SNI = hostname original; certificado validado contra ele.
		...(isTls ? { servername: spec.hostname } : {}),
		timeout: spec.timeoutMs,
	};
}

/** Executa a requisição com o transporte Node REAL (produção). */
export function nodeTransport(spec: TransportRequestSpec): Promise<http.IncomingMessage> {
	return new Promise((resolve, reject) => {
		const mod = spec.protocol === 'https:' ? https : http;
		const req = mod.request(buildRequestOptions(spec), (res) => resolve(res));
		req.on('timeout', () => {
			req.destroy(new Error('TIMEOUT'));
		});
		req.on('error', reject);
		req.end();
	});
}

export interface LimitedBody {
	text: string;
	bytes: number;
}

/**
 * Lê um stream com limite após DESCOMPRESSÃO (gzip/deflate aplicados
 * aqui; o limite vale sobre o conteúdo já descomprimido). Estoura o
 * limite → destroy + RESPONSE_TOO_LARGE.
 */
export async function readBodyStream(
	stream: NodeJS.ReadableStream,
	contentEncoding: string,
	maxBytes: number,
): Promise<LimitedBody> {
	let source = stream as NodeJS.ReadableStream & { destroy: () => void };
	const encoding = (contentEncoding || '').toLowerCase();
	if (encoding === 'gzip') source = stream.pipe(zlib.createGunzip()) as unknown as NodeJS.ReadableStream & { destroy: () => void };
	else if (encoding === 'deflate') source = stream.pipe(zlib.createInflate()) as unknown as NodeJS.ReadableStream & { destroy: () => void };

	const chunks: Buffer[] = [];
	let total = 0;
	for await (const chunk of source) {
		const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string);
		total += buf.length;
		if (total > maxBytes) {
			source.destroy();
			metadataError('RESPONSE_TOO_LARGE', 'Resposta excede o limite de tamanho permitido.');
		}
		chunks.push(buf);
	}
	return { text: Buffer.concat(chunks).toString('utf8'), bytes: total };
}

/** Stream utilitário para testes/fixtures. */
export function readableFromChunks(chunks: Buffer[]): Readable {
	return Readable.from(chunks);
}
