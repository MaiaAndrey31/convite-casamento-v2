/**
 * Testes de segurança do cliente HTTP (§7/§23) — DNS e transporte
 * INJETADOS: nenhuma requisição real sai do processo. Os asserts
 * comprovam que endereços perigosos NUNCA alcançam o transporte.
 */

import { describe, expect, it } from 'vitest';
import zlib from 'node:zlib';
import { Readable } from 'node:stream';
import {
	fetchHtml,
	MAX_REDIRECTS,
	type TransportFn,
	type TransportSpec,
	type SafeFetchDeps,
} from './safe-http-client';
import { GiftMetadataError } from '../errors';

function htmlResponse(body = '<html><head><title>Produto</title></head></html>', extra: Record<string, string> = {}) {
	return {
		statusCode: 200,
		headers: { 'content-type': 'text/html; charset=utf-8', ...extra },
		body: Readable.from([Buffer.from(body, 'utf8')]),
	};
}

function redirectResponse(location: string) {
	return { statusCode: 302, headers: { location }, body: Readable.from([Buffer.from('movido')]) };
}

function fakeDns(map: Record<string, string[]>): SafeFetchDeps['dnsLookup'] {
	return async (hostname: string) => (map[hostname] ?? []).map((address) => ({ address }));
}

async function code(promise: Promise<unknown>): Promise<string | undefined> {
	try {
		await promise;
		return undefined;
	} catch (e) {
		return e instanceof GiftMetadataError ? e.code : `OUTRO:${(e as Error).name}`;
	}
}

describe('fetchHtml — caminho seguro', () => {
	it('200 HTML → conteúdo retornado com URL final', async () => {
		const transport: TransportFn = async () => htmlResponse();
		const deps: SafeFetchDeps = { dnsLookup: fakeDns({ 'loja.example': ['93.184.216.34'] }), transport };
		const r = await fetchHtml({ url: 'https://loja.example/produto' }, deps);
		expect(r.html).toContain('Produto');
		expect(r.finalUrl).toBe('https://loja.example/produto');
		expect(r.redirects).toBe(0);
		expect(r.responseBytes).toBeGreaterThan(0);
	});

	it('conexão usa EXCLUSIVAMENTE o IP validado (pin)', async () => {
		const seen: TransportSpec[] = [];
		const transport: TransportFn = async (spec) => {
			seen.push(spec);
			return htmlResponse();
		};
		const deps: SafeFetchDeps = {
			dnsLookup: fakeDns({ 'loja.example': ['93.184.216.34', '93.184.216.99'] }),
			transport,
		};
		await fetchHtml({ url: 'https://loja.example/x' }, deps);
		expect(seen[0]!.pinnedAddress).toBe('93.184.216.34');
		expect(seen[0]!.hostname).toBe('loja.example'); // Host/SNI originais preservados
	});
});

describe('fetchHtml — redirecionamentos', () => {
	it('segue redirect público→público e registra o salto', async () => {
		const deps: SafeFetchDeps = { dnsLookup: fakeDns({ 'a.example': ['1.1.1.1'], 'b.example': ['2.2.2.2'] }) };
		const transport: TransportFn = async (spec) =>
			spec.hostname === 'a.example' ? redirectResponse('https://b.example/fim') : htmlResponse();
		const r = await fetchHtml({ url: 'https://a.example/inicio' }, { ...deps, transport });
		expect(r.redirects).toBe(1);
		expect(r.finalUrl).toBe('https://b.example/fim');
	});

	it('redirect público→privado: BLOQUEADO antes de tocar o transporte', async () => {
		let transportCalls = 0;
		const transport: TransportFn = async () => {
			transportCalls++;
			return redirectResponse('http://127.0.0.1/admin');
		};
		const deps: SafeFetchDeps = { dnsLookup: fakeDns({ 'loja.example': ['1.1.1.1'], '127.0.0.1': ['127.0.0.1'] }) };
		const err = await code(fetchHtml({ url: 'https://loja.example/x' }, { ...deps, transport }));
		expect(err).toBe('DNS_ALL_ADDRESSES_BLOCKED');
		expect(transportCalls).toBe(1); // só o primeiro salto; o privado nunca é contactado
	});

	it('redirects em excesso → REDIRECT_LIMIT_EXCEEDED', async () => {
		let calls = 0;
		const transport: TransportFn = async () => {
			calls++;
			return redirectResponse(`/r${calls}`);
		};
		const deps: SafeFetchDeps = { dnsLookup: fakeDns({ 'loja.example': ['1.1.1.1'] }) };
		const err = await code(fetchHtml({ url: 'https://loja.example/x' }, { ...deps, transport }));
		expect(err).toBe('REDIRECT_LIMIT_EXCEEDED');
		expect(calls).toBe(MAX_REDIRECTS + 1);
	});

	it('redirect para porta não autorizada → PORT_NOT_ALLOWED', async () => {
		const transport: TransportFn = async () => redirectResponse('https://loja.example:8443/x');
		const deps: SafeFetchDeps = { dnsLookup: fakeDns({ 'loja.example': ['1.1.1.1'] }) };
		expect(await code(fetchHtml({ url: 'https://loja.example/x' }, { ...deps, transport }))).toBe('PORT_NOT_ALLOWED');
	});
});

describe('fetchHtml — limites de recurso', () => {
	it('resposta acima de 3 MiB (descomprimida) → RESPONSE_TOO_LARGE', async () => {
		const big = Buffer.alloc(3 * 1024 * 1024 + 16, 0x61);
		const transport: TransportFn = async () => ({
			statusCode: 200,
			headers: { 'content-type': 'text/html' },
			body: Readable.from([big]),
		});
		const deps: SafeFetchDeps = { dnsLookup: fakeDns({ 'loja.example': ['1.1.1.1'] }) };
		expect(await code(fetchHtml({ url: 'https://loja.example/x' }, { ...deps, transport }))).toBe('RESPONSE_TOO_LARGE');
	});

	it('gzip que estoura o limite APÓS descompressão → RESPONSE_TOO_LARGE', async () => {
		const gzipped = zlib.gzipSync(Buffer.alloc(4 * 1024 * 1024, 0x62));
		const transport: TransportFn = async () => ({
			statusCode: 200,
			headers: { 'content-type': 'text/html', 'content-encoding': 'gzip' },
			body: Readable.from([gzipped]),
		});
		const deps: SafeFetchDeps = { dnsLookup: fakeDns({ 'loja.example': ['1.1.1.1'] }) };
		expect(await code(fetchHtml({ url: 'https://loja.example/x' }, { ...deps, transport }))).toBe('RESPONSE_TOO_LARGE');
	});

	it('gzip dentro do limite é descomprimido corretamente', async () => {
		const payload = '<html><body>ok gzip</body></html>';
		const gzipped = zlib.gzipSync(Buffer.from(payload, 'utf8'));
		const transport: TransportFn = async () => ({
			statusCode: 200,
			headers: { 'content-type': 'text/html', 'content-encoding': 'gzip' },
			body: Readable.from([gzipped]),
		});
		const deps: SafeFetchDeps = { dnsLookup: fakeDns({ 'loja.example': ['1.1.1.1'] }) };
		const r = await fetchHtml({ url: 'https://loja.example/x' }, { ...deps, transport });
		expect(r.html).toBe(payload);
	});

	it('Content-Type não-HTML → INCOMPATIBLE_CONTENT_TYPE', async () => {
		const transport: TransportFn = async () => ({
			statusCode: 200,
			headers: { 'content-type': 'application/json' },
			body: Readable.from([Buffer.from('{}')]),
		});
		const deps: SafeFetchDeps = { dnsLookup: fakeDns({ 'loja.example': ['1.1.1.1'] }) };
		expect(await code(fetchHtml({ url: 'https://loja.example/x' }, { ...deps, transport }))).toBe('INCOMPATIBLE_CONTENT_TYPE');
	});

	it('HTTP 403 → NETWORK_ERROR com status (loja bloqueante)', async () => {
		const transport: TransportFn = async () => ({
			statusCode: 403,
			headers: { 'content-type': 'text/html' },
			body: Readable.from([Buffer.from('bloqueado')]),
		});
		const deps: SafeFetchDeps = { dnsLookup: fakeDns({ 'loja.example': ['1.1.1.1'] }) };
		try {
			await fetchHtml({ url: 'https://loja.example/x' }, { ...deps, transport });
			expect.unreachable('deveria lançar');
		} catch (e) {
			expect((e as GiftMetadataError).code).toBe('NETWORK_ERROR');
			expect((e as GiftMetadataError).details?.status).toBe(403);
		}
	});

	it('transporte que trava → TIMEOUT no deadline', async () => {
		const transport: TransportFn = async () => new Promise(() => undefined); // nunca resolve
		const deps: SafeFetchDeps = { dnsLookup: fakeDns({ 'loja.example': ['1.1.1.1'] }), timeoutMs: 120 };
		expect(await code(fetchHtml({ url: 'https://loja.example/x' }, { ...deps, transport }))).toBe('TIMEOUT');
	}, 5000);
});

describe('fetchHtml — URL de entrada (regras §7.1)', () => {
	const deps: SafeFetchDeps = { dnsLookup: fakeDns({}) };

	it('protocolo proibido → UNSUPPORTED_PROTOCOL', async () => {
		expect(await code(fetchHtml({ url: 'file:///etc/passwd' }, deps))).toBe('UNSUPPORTED_PROTOCOL');
	});

	it('credenciais embutidas → CREDENTIALS_IN_URL', async () => {
		expect(await code(fetchHtml({ url: 'https://u:p@loja.example/' }, deps))).toBe('CREDENTIALS_IN_URL');
	});

	it('host que resolve para privado → bloqueado sem contato', async () => {
		expect(await code(fetchHtml({ url: 'https://interno.example/' }, { dnsLookup: fakeDns({ 'interno.example': ['10.1.2.3'] }) }))).toBe('DNS_ALL_ADDRESSES_BLOCKED');
	});
});
