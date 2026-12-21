/**
 * Testes do classificador de IP — evidência comportamental do bloqueio
 * SSRF (§7.2/§23). Nenhum endereço real é contactado: classificação
 * pura sobre literais.
 */

import { describe, expect, it } from 'vitest';
import { classifyAddress, classifyAddressList } from './ip-classifier';

const ALLOWED = ['8.8.8.8', '93.184.216.34', '104.16.249.13', '2606:4700::1111', '2001:4860:4860::8888'];
const BLOCKED_V4 = [
	'127.0.0.1', '127.8.8.8', // loopback
	'10.0.0.1', '172.16.0.1', '172.31.255.255', '192.168.1.1', // privados
	'169.254.169.254', '169.254.1.1', // link-local / metadata cloud
	'0.0.0.0', // não especificado
	'255.255.255.255', // broadcast
	'100.64.0.1', '100.127.255.255', // CGNAT 100.64/10
	'192.0.0.1', '192.0.2.1', '198.18.0.1', '198.51.100.1', '203.0.113.5', // especiais/doc/benchmark
	'224.0.0.1', '239.255.255.255', // multicast
];
const BLOCKED_V6 = [
	'::1', // loopback
	'fe80::1', // link-local
	'fc00::1', 'fd12:3456::1', // ULA
	'ff02::1', // multicast
	'::', // não especificado
	'::ffff:127.0.0.1', '::ffff:10.0.0.1', '::ffff:169.254.169.254', // mapeado (re-classifica)
	'2001:db8::1', // documentação
	'2002:7f00:0001::', // 6to4 embutindo 127.0.0.1
	'2001:30::1', // NAT64 (prefixo de teste bem conhecido)
];

describe('classifyAddress — fail closed', () => {
	it.each(ALLOWED)('permite unicast global: %s', (ip) => {
		expect(classifyAddress(ip).allowed).toBe(true);
	});

	it.each(BLOCKED_V4)('bloqueia IPv4 perigoso: %s', (ip) => {
		expect(classifyAddress(ip).allowed).toBe(false);
	});

	it.each(BLOCKED_V6)('bloqueia IPv6 perigoso: %s', (ip) => {
		expect(classifyAddress(ip).allowed).toBe(false);
	});

	it('IPv4 mapeado em pública ainda é aceito (mapeia e re-classifica)', () => {
		// ::ffff:8.8.8.8 não está na lista de bloqueio; é re-classificado como 8.8.8.8.
		expect(classifyAddress('::ffff:8.8.8.8').allowed).toBe(true);
	});

	it('rejeita entrada inválida (não é endereço)', () => {
		expect(classifyAddress('loja.example').allowed).toBe(false);
		expect(classifyAddress('').allowed).toBe(false);
		expect(classifyAddress('999.999.999.999').allowed).toBe(false);
	});
});

describe('classifyAddressList — uma só resposta ruim bloqueia o hostname', () => {
	it('todas públicas → permitido', () => {
		expect(classifyAddressList(['8.8.8.8', '93.184.216.34']).allowed).toBe(true);
	});

	it('DNS misto (pública + privada) → hostname bloqueado', () => {
		const r = classifyAddressList(['8.8.8.8', '127.0.0.1']);
		expect(r.allowed).toBe(false);
		expect(r.blockedCount).toBe(1);
	});

	it('lista vazia → bloqueada (fail closed)', () => {
		expect(classifyAddressList([]).allowed).toBe(false);
	});
});
