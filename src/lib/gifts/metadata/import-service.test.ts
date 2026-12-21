/**
 * Testes do serviço de importação — §2–§8. Transporte DNS/HTTP
 * INJETADOS: nenhuma requisição real; contagem efetiva comprovada.
 */

import { describe, expect, it } from 'vitest';
import { Readable } from 'node:stream';
import { createImportService, ImportRejectedError } from './import-service';
import { createMetadataCache } from './cache/metadata-cache';
import { createRateLimiter } from './rate-limit';
import { FIXTURES } from './fixtures';
import type { TransportFn, TransportSpec } from './security/safe-http-client';

function htmlResponse(body: string) {
	return {
		statusCode: 200,
		headers: { 'content-type': 'text/html; charset=utf-8' },
		body: Readable.from([Buffer.from(body, 'utf8')]),
	};
}

const fakeDns = (map: Record<string, string[]>) => async (hostname: string) => (map[hostname] ?? []).map((address) => ({ address }));

const PUBLIC_DNS = fakeDns({ 'loja.example': ['93.184.216.34'] });

interface CountingTransport {
	fn: TransportFn;
	calls: TransportSpec[];
}

function countingTransport(response: () => ReturnType<typeof htmlResponse>): CountingTransport {
	const calls: TransportSpec[] = [];
	const fn: TransportFn = async (spec) => {
		calls.push(spec);
		return response();
	};
	return { fn, calls };
}

function makeService(overrides: Partial<Parameters<typeof createImportService>[0]> = {}) {
	const { fn } = countingTransport(() => htmlResponse(FIXTURES.jsonLdFull));
	return createImportService({
		authorize: async () => 'uid-admin-1',
		safeFetchDeps: { dnsLookup: PUBLIC_DNS, transport: fn },
		rateLimiters: {
			admin: createRateLimiter({ windowMs: 3_600_000, maxPerWindow: 5 }),
			guest: createRateLimiter({ windowMs: 3_600_000, maxPerWindow: 5 }),
			byDomain: createRateLimiter({ windowMs: 3_600_000, maxPerWindow: 5 }),
		},
		...overrides,
	});
}

describe('importUrl — fluxo principal (§2)', () => {
	it('admin autorizado → prévia completa com campos e fieldSources', async () => {
		const svc = makeService();
		const preview = await svc.importUrl('https://loja.example/produto/airfry');
		expect(preview.status).toBe('complete');
		expect(preview.metadata?.title).toBe('Fritadeira Global AirFry 4.5L');
		expect(preview.metadata?.estimatedPriceInCents).toBe(129990);
		expect(preview.metadata?.gtin).toBe('7891234567895');
		expect(preview.fieldSources?.title).toBe('json-ld');
		expect(preview.fromCache).toBe(false);
		expect(preview.requiresManualReview).toBe(false);
	});

	it('NÃO retorna HTML bruto nem stack em nenhum estado', async () => {
		const svc = makeService();
		const preview = await svc.importUrl('https://loja.example/produto');
		const json = JSON.stringify(preview);
		// 'description' contém 'script' como子串 — a asserção correta é por TAG.
		expect(json).not.toContain('<script');
		expect(json).not.toContain('</script');
		expect(json).not.toContain('onerror');
		expect(json).not.toContain('93.184.216.34');
		expect(json).not.toContain('Error');
	});
});

describe('importUrl — autorização (§16)', () => {
	it('não autorizado → rejeitado ANTES de qualquer requisição externa', async () => {
		let fetches = 0;
		const transport: TransportFn = async () => {
			fetches++;
			return htmlResponse(FIXTURES.jsonLdFull);
		};
		const svc = createImportService({
			authorize: async () => {
				throw new Error('sem sessão');
			},
			safeFetchDeps: { dnsLookup: PUBLIC_DNS, transport },
		});
		await expect(svc.importUrl('https://loja.example/x')).rejects.toThrow('sem sessão');
		expect(fetches).toBe(0);
	});

	it('cache hit NÃO pula a autorização', async () => {
		const cache = createMetadataCache();
		const now = () => 0;
		const svc = makeService({ cache, now });
		// Pré-aquece o cache com um resultado (serviço autorizado).
		await svc.importUrl('https://loja.example/produto');
		// Agora autorizador falha: cache tem o dado, mas autorização manda.
		const denied = createImportService({
			authorize: async () => {
				throw new Error('sessão expirada');
			},
			cache,
			now,
		});
		await expect(denied.importUrl('https://loja.example/produto')).rejects.toThrow('sessão expirada');
	});
});

describe('importUrl — cache e deduplicação (§5/§7)', () => {
	it('segunda chamada idêntica → cache hit sem nova requisição', async () => {
		const svc = makeService();
		const first = await svc.importUrl('https://loja.example/produto');
		const second = await svc.importUrl('https://loja.example/produto');
		expect(first.fromCache).toBe(false);
		expect(second.fromCache).toBe(true);
		expect(second.metadata?.title).toBe(first.metadata?.title);
		expect(svc._debug().cacheSize).toBe(1);
	});

	it('URL com rastreio diferente cai na MESMA chave (identidade preservada)', async () => {
		const svc = makeService();
		await svc.importUrl('https://loja.example/produto?utm_source=x');
		const second = await svc.importUrl('https://loja.example/produto');
		expect(second.fromCache).toBe(true);
		expect(svc._debug().cacheSize).toBe(1);
	});

	it('variantes diferentes NÃO compartilham cache', async () => {
		const { fn, calls } = countingTransport(() => htmlResponse(FIXTURES.jsonLdFull));
		const svc = createImportService({
			authorize: async () => 'uid-admin-1',
			safeFetchDeps: { dnsLookup: PUBLIC_DNS, transport: fn },
		});
		await svc.importUrl('https://loja.example/p?cor=azul&voltagem=127v');
		await svc.importUrl('https://loja.example/p?cor=vermelho&voltagem=220v');
		expect(calls.length).toBe(2);
		expect(svc._debug().cacheSize).toBe(2);
	});

	it('10 chamadas simultâneas ⇒ 1 requisição externa', async () => {
		const { fn, calls } = countingTransport(() => htmlResponse(FIXTURES.jsonLdFull));
		const svc = createImportService({
			authorize: async () => 'uid-admin-1',
			safeFetchDeps: { dnsLookup: PUBLIC_DNS, transport: fn },
		});
		const previews = await Promise.all(
			Array.from({ length: 10 }, () => svc.importUrl('https://loja.example/mesmo')),
		);
		expect(calls.length).toBe(1);
		expect(previews.every((p) => p.status === 'complete')).toBe(true);
	});

	it('falha em operação compartilhada não deixa promise permanente', async () => {
		const transport: TransportFn = async () => {
			throw new Error('socket reset');
		};
		const svc = createImportService({
			authorize: async () => 'uid-admin-1',
			safeFetchDeps: { dnsLookup: PUBLIC_DNS, transport },
		});
		await Promise.allSettled([svc.importUrl('https://loja.example/x'), svc.importUrl('https://loja.example/x')]);
		expect(svc._debug().inFlight).toBe(0);
	});

	it('invalidate manual remove a entrada (re-extração)', async () => {
		const svc = makeService();
		await svc.importUrl('https://loja.example/produto');
		svc.invalidate('https://loja.example/produto');
		expect(svc._debug().cacheSize).toBe(0);
	});
});

describe('importUrl — limites de utilização (§6/§8)', () => {
	it('limite de identidade excedido → usage_limited (sem rede)', async () => {
		const { fn, calls } = countingTransport(() => htmlResponse(FIXTURES.jsonLdFull));
		const svc = createImportService({
			authorize: async () => 'uid-admin-1',
			safeFetchDeps: { dnsLookup: PUBLIC_DNS, transport: fn },
			rateLimiters: {
				admin: createRateLimiter({ windowMs: 3_600_000, maxPerWindow: 1 }),
				guest: createRateLimiter({ windowMs: 3_600_000, maxPerWindow: 5 }),
				byDomain: createRateLimiter({ windowMs: 3_600_000, maxPerWindow: 5 }),
			},
		});
		await svc.importUrl('https://loja.example/um');
		await expect(svc.importUrl('https://loja.example/dois')).rejects.toBeInstanceOf(ImportRejectedError);
		await expect(svc.importUrl('https://loja.example/tres')).rejects.toMatchObject({ status: 'usage_limited' });
		expect(calls.length).toBe(1);
	});

	it('URL inválida → blocked_by_security antes de limites/rede', async () => {
		const svc = makeService();
		await expect(svc.importUrl('javascript:alert(1)')).rejects.toMatchObject({ status: 'blocked_by_security' });
	});
});

describe('importUrl — estados controlados (§3)', () => {
	it('loja bloqueante (CAPTCHA) → store_blocked (resultado tipado)', async () => {
		const { fn } = countingTransport(() => htmlResponse(FIXTURES.captchaPage));
		const svc = createImportService({
			authorize: async () => 'uid-admin-1',
			safeFetchDeps: { dnsLookup: PUBLIC_DNS, transport: fn },
		});
		const preview = await svc.importUrl('https://loja.example/captcha');
		expect(preview.status).toBe('store_blocked');
		expect(preview.metadata).toBeUndefined();
	});

	it('host com IP privado → blocked_by_security SEM tocar o transporte', async () => {
		let transportCalls = 0;
		const transport: TransportFn = async () => {
			transportCalls++;
			return htmlResponse('<html></html>');
		};
		const svc = createImportService({
			authorize: async () => 'uid-admin-1',
			safeFetchDeps: { dnsLookup: fakeDns({ 'interno.example': ['10.0.0.5'] }), transport },
		});
		const preview = await svc.importUrl('https://interno.example/x');
		expect(preview.status).toBe('blocked_by_security');
		expect(transportCalls).toBe(0);
	});

	it('timeout da extração → ImportRejectedError timeout (falha temporária)', async () => {
		const transport: TransportFn = async () => new Promise(() => undefined);
		const svc = createImportService({
			authorize: async () => 'uid-admin-1',
			safeFetchDeps: { dnsLookup: fakeDns({ 'lento.example': ['1.1.1.1'] }), transport, timeoutMs: 80 },
		});
		await expect(svc.importUrl('https://lento.example/x')).rejects.toMatchObject({ status: 'timeout' });
	});

	it('parcial → preview parcial com complementação possível', async () => {
		const { fn } = countingTransport(() => htmlResponse(FIXTURES.twitterOnly));
		const svc = createImportService({
			authorize: async () => 'uid-admin-1',
			safeFetchDeps: { dnsLookup: PUBLIC_DNS, transport: fn },
		});
		const preview = await svc.importUrl('https://loja.example/garrafa');
		expect(preview.status).toBe('partial');
		expect(preview.metadata?.title).toBe('Garrafa Térmica 1L — Aço Inox');
	});
});
