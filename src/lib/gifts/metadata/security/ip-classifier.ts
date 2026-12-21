/**
 * Classificador de endereços IP — bloqueio SSRF (ETAPA 05, bloco 05.2)
 *
 * POLÍTICA FAIL-CLOSED: um endereço só é permitido se NÃO pertence a
 * NENHUM SpecialRange do ipaddr.js (loopback, privado, link-local —
 * incl. metadata cloud 169.254.169.254 —, ULA, multicast, reserved/doc/
 * benchmark, CGNAT, unspecified, translated/rangeDeprecated etc.).
 * IPv4-mapped em IPv6 é DESMAIADO e re-classificado como IPv4 (§7.2).
 *
 * Sem regex: classificação exclusivamente pela biblioteca ipaddr.js.
 */

import ipaddr from 'ipaddr.js';

export interface AddressClassification {
	allowed: boolean;
	/** Motivo interno (nunca exposto ao cliente). */
	reason?: string;
}

type RangeEntry = [unknown, number];

/** Lê a tabela SpecialRanges do endereço (API pública estável do ipaddr.js 2.x). */
function specialRangesOf(addr: ipaddr.IPv4 | ipaddr.IPv6): Record<string, unknown> {
	const d = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(addr), 'SpecialRanges');
	return (d?.value ?? {}) as Record<string, unknown>;
}

function matchesAnySpecialRange(addr: ipaddr.IPv4 | ipaddr.IPv6): boolean {
	const ranges = specialRangesOf(addr);
	for (const spec of Object.values(ranges)) {
		const isTupleList = Array.isArray(spec) && Array.isArray((spec as unknown[])[0]);
		if (isTupleList) {
			const list = spec as RangeEntry[];
			if (list.some(([a, bits]) => (addr as { match: (x: unknown, b: number) => boolean }).match(a, bits))) return true;
		} else {
			const [a, bits] = spec as RangeEntry;
			if ((addr as { match: (x: unknown, b: number) => boolean }).match(a, bits)) return true;
		}
	}
	return false;
}

/** Classifica UM endereço (literal). Nunca lança: falha de parse = bloqueio. */
export function classifyAddress(raw: string): AddressClassification {
	let parsed: ipaddr.IPv4 | ipaddr.IPv6;
	try {
		parsed = ipaddr.parse(raw.trim());
	} catch {
		return { allowed: false, reason: 'invalid-address' };
	}

	if (parsed instanceof ipaddr.IPv6) {
		if (parsed.isIPv4MappedAddress()) {
			// §7.2: IPv4 mapeado em IPv6 → re-classificar como IPv4.
			return classifyAddress(parsed.toIPv4Address().toString());
		}
		if (matchesAnySpecialRange(parsed)) return { allowed: false, reason: 'special-range-v6' };
		return { allowed: true };
	}

	if (matchesAnySpecialRange(parsed)) return { allowed: false, reason: 'special-range-v4' };
	return { allowed: true };
}

/**
 * Valida uma LISTA de endereços (respostas do DNS para um hostname).
 * Fail closed: UMA resposta ruim bloqueia o hostname inteiro (evita
 * A-record misto como vetor de DNS rebinding).
 */
export function classifyAddressList(addresses: string[]): { allowed: boolean; blockedCount: number } {
	let blocked = 0;
	for (const a of addresses) {
		if (!classifyAddress(a).allowed) blocked++;
	}
	return { allowed: blocked === 0 && addresses.length > 0, blockedCount: blocked };
}
