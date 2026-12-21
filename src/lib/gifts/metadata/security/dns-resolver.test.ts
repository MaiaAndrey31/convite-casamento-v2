/**
 * Testes do resolvedor DNS seguro (§7.3/§23) — DNS INJETADO: nenhuma
 * requisição real é feita; o transporte só existe de fato depois daqui.
 */

import { describe, expect, it } from 'vitest';
import { resolveSafeAddresses, type DnsLookupFn } from './dns-resolver';
import { GiftMetadataError } from '../errors';

function fakeLookup(answers: string[]): DnsLookupFn {
	return async () => answers.map((address) => ({ address }));
}

async function code(promise: Promise<unknown>): Promise<string | undefined> {
	try {
		await promise;
		return undefined;
	} catch (e) {
		return e instanceof GiftMetadataError ? e.code : `OUTRO:${(e as Error).name}`;
	}
}

describe('resolveSafeAddresses', () => {
	it('host público → endereços validados + pin', async () => {
		const r = await resolveSafeAddresses('loja.example', fakeLookup(['93.184.216.34', '93.184.216.35']));
		expect(r.addresses).toEqual(['93.184.216.34', '93.184.216.35']);
		expect(r.pinnedAddress).toBe('93.184.216.34');
		expect(r.lookupMs).toBeGreaterThanOrEqual(0);
	});

	it('host com loopback → DNS_ALL_ADDRESSES_BLOCKED', async () => {
		expect(
			await code(resolveSafeAddresses('evil.example', fakeLookup(['93.184.216.34', '127.0.0.1']))),
		).toBe('DNS_ALL_ADDRESSES_BLOCKED');
	});

	it('DNS misto (pública + metadata cloud) → bloqueado', async () => {
		expect(
			await code(resolveSafeAddresses('evil.example', fakeLookup(['169.254.169.254']))),
		).toBe('DNS_ALL_ADDRESSES_BLOCKED');
	});

	it('literal IPv4 público passa (o transporte ainda conecta no IP validado)', async () => {
		const r = await resolveSafeAddresses('93.184.216.34', fakeLookup(['93.184.216.34']));
		expect(r.pinnedAddress).toBe('93.184.216.34');
	});

	it('literal IPv4 privado passa pela resolução mas é bloqueado pela validação', async () => {
		expect(await code(resolveSafeAddresses('192.168.1.1', fakeLookup(['192.168.1.1'])))).toBe('DNS_ALL_ADDRESSES_BLOCKED');
	});

	it('falha de resolução → DNS_RESOLUTION_FAILED', async () => {
		const failing: DnsLookupFn = async () => {
			throw new Error('ENOTFOUND');
		};
		expect(await code(resolveSafeAddresses('nao-existe.example', failing))).toBe('DNS_RESOLUTION_FAILED');
	});

	it('resposta vazia do DNS → DNS_RESOLUTION_FAILED', async () => {
		expect(await code(resolveSafeAddresses('vazio.example', fakeLookup([])))).toBe('DNS_RESOLUTION_FAILED');
	});

	it('detalhes do erro NÃO vazam os IPs', async () => {
		try {
			await resolveSafeAddresses('evil.example', fakeLookup(['10.0.0.5']));
			expect.unreachable('deveria lançar');
		} catch (e) {
			const err = e as GiftMetadataError;
			expect(err.code).toBe('DNS_ALL_ADDRESSES_BLOCKED');
			expect(JSON.stringify(err.details ?? {})).not.toContain('10.0.0.5');
		}
	});
});
