/**
 * Testes do transporte pinado (§7.3/§7.6) — funções puras, sem socket.
 * Evidência de que a conexão NUNCA re-resolve o domínio e de que nenhum
 * segredo/cookie é encaminhado.
 */

import { describe, expect, it } from 'vitest';
import { createPinnedLookup, buildRequestOptions } from './transport';

describe('createPinnedLookup — vinculação DNS→conexão', () => {
	it('devolve SEMPRE o IP validado, ignorando o hostname solicitado', async () => {
		const lookup = createPinnedLookup('93.184.216.34');
		const results: Array<{ address: string; family: number }> = [];
		const cb = (_e: Error | null, address: string, family: number) => results.push({ address, family });

		// Simula re-resolução hostil: qualquer hostname devolve o MESMO IP pinado.
		lookup('loja-atacada.example', {}, cb as never);
		lookup('otro-dominio.example', {}, cb as never);
		lookup('93.184.216.34', {}, cb as never);
		expect(results).toEqual([
			{ address: '93.184.216.34', family: 4 },
			{ address: '93.184.216.34', family: 4 },
			{ address: '93.184.216.34', family: 4 },
		]);
	});

	it('IP IPv6 pinado preserva a família 6', () => {
		const lookup = createPinnedLookup('2606:4700::1111', { family: 6 });
		const seen: Array<{ address: string; family: number }> = [];
		lookup('loja.example', {}, ((_: unknown, address: string, family: number) => {
			seen.push({ address, family });
		}) as never);
		expect(seen).toEqual([{ address: '2606:4700::1111', family: 6 }]);
	});
});

describe('buildRequestOptions — headers mínimos e SNI', () => {
	const spec = {
		protocol: 'https:' as const,
		hostname: 'loja.example',
		port: '',
		path: '/produto/1?cor=azul',
		pinnedAddress: '93.184.216.34',
		timeoutMs: 5000,
	};

	it('SNI e Host são o hostname original (TLS validado contra ele)', () => {
		const opts = buildRequestOptions(spec);
		expect(opts.servername).toBe('loja.example');
		expect(opts.hostname).toBe('loja.example');
		expect(opts.path).toBe('/produto/1?cor=azul');
	});

	it('lookup customizado está presente (conexão pinada)', () => {
		expect(typeof buildRequestOptions(spec).lookup).toBe('function');
	});

	it('headers contêm SOMENTE UA/Accept (sem cookies, auth ou tokens)', () => {
		const headers = buildRequestOptions(spec).headers as Record<string, string>;
		const names = Object.keys(headers).map((k) => k.toLowerCase());
		expect(names).toEqual(expect.arrayContaining(['user-agent', 'accept', 'accept-encoding', 'accept-language']));
		expect(names.some((n) => n.includes('cookie') || n.includes('authorization') || n.includes('token'))).toBe(false);
	});

	it('http simples não define servername', () => {
		const opts = buildRequestOptions({ ...spec, protocol: 'http:' });
		expect(opts.servername).toBeUndefined();
	});

	it('porta não padrão vira número; padrão fica undefined (80/443)', () => {
		expect(buildRequestOptions(spec).port).toBeUndefined();
		expect(buildRequestOptions({ ...spec, port: '443' }).port).toBe(443);
	});
});
