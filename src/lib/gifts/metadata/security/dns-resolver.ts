/**
 * resolvedor DNS seguro — camada 2 da proteção SSRF (ETAPA 05, bloco 05.2)
 *
 * Resolve o hostname ANTES da conexão (dns.promises.lookup com all:true)
 * e valida TODOS os endereços retornados pelo ip-classifier. Se
 * QUALQUER endereço for proibido, o hostname inteiro é bloqueado
 * (fail closed — evita A-record misto como vetor de DNS rebinding).
 *
 * O resultado alimenta o transporte pinado: a conexão usa EXCLUSIVAMENTE
 * um endereço já validado (ver safe-http-client), então uma segunda
 * resolução na camada de transporte não existe.
 */

import dns from 'node:dns';
import { classifyAddressList } from './ip-classifier';
import { metadataError } from '../errors';

/** Assinatura injetável para testes determinísticos (sem DNS real). */
export type DnsLookupFn = (hostname: string) => Promise<Array<{ address: string }>>;

export const defaultDnsLookup: DnsLookupFn = (hostname) =>
	dns.promises.lookup(hostname, { all: true }) as Promise<Array<{ address: string }>>;

export interface SafeDnsResult {
	/** Todos os endereços validados como públicos (hostname bloqueado se qualquer um for ruim). */
	addresses: string[];
	/** Endereço que a conexão pinada usará (primeiro da lista validada). */
	pinnedAddress: string;
	lookupMs: number;
}

/**
 * Resolve e valida. Lança GiftMetadataError:
 * - DNS_RESOLUTION_FAILED (erro de resolução);
 * - DNS_ALL_ADDRESSES_BLOCKED (qualquer endereço proibido).
 * Os detalhes NUNCA incluem os IPs (sem exposição de infraestrutura).
 */
export async function resolveSafeAddresses(
	hostname: string,
	lookup: DnsLookupFn = defaultDnsLookup,
): Promise<SafeDnsResult> {
	const startedAt = Date.now();
	let records: Array<{ address: string }>;
	try {
		records = await lookup(hostname);
	} catch {
		metadataError('DNS_RESOLUTION_FAILED', 'Não foi possível resolver o endereço do host informado.');
	}
	const addresses = records.map((r) => r.address).filter((a) => typeof a === 'string' && a !== '');
	if (addresses.length === 0) {
		metadataError('DNS_RESOLUTION_FAILED', 'Host informado não retornou endereços.');
	}

	const { allowed, blockedCount } = classifyAddressList(addresses);
	if (!allowed) {
		metadataError('DNS_ALL_ADDRESSES_BLOCKED', 'O host informado resolve para endereços não permitidos.', {
			addressCount: addresses.length,
			blockedCount,
		});
	}

	return { addresses, pinnedAddress: addresses[0]!, lookupMs: Date.now() - startedAt };
}
