/**
 * Cache de metadados — bloco 05.4 (§5/§6/§7).
 *
 * Cache EM MEMÓRIA (processo) com LRU e TTL POR RESULTADO:
 * - completa: 24 h; parcial: 1 h; store_blocked: 2 h (evita martelada
 *   em bot-wall); indisponível/parse: 10 min;
 * - timeout/erro temporário/NON-NETWORK: NÃO armazenado (falha temporária
 *   nunca bloqueia nova tentativa por 24 h);
 * - rejeição de SEGURANÇA: nunca armazenada (§6).
 *
 * Limitações documentadas (serverless): memória não é compartilhada
 * entre instâncias da Vercel — cada instância tem seu próprio cache;
 * suficiente para o porte do projeto. Sem Redis/filas nesta etapa.
 *
 * Autorização NÃO é responsabilidade daqui: quem chama o cache já
 * validou a sessão (inclusive em cache hit).
 */

import { buildCompareKey } from '../url-normalizer';
import type { ImportPreviewStatus } from '../import-contract';
import type { ProductMetadataResult } from '../types';

export interface CacheEntry {
	result: ProductMetadataResult;
	storedAt: number;
	ttlMs: number;
}

/** TTL por resultado (§6) — valores justificados no doc de arquitetura. */
export const TTL_BY_STATUS: Partial<Record<ImportPreviewStatus, number>> = {
	complete: 24 * 60 * 60 * 1000,
	partial: 60 * 60 * 1000,
	store_blocked: 2 * 60 * 60 * 1000,
	unavailable: 10 * 60 * 1000,
	parse_failed: 10 * 60 * 1000,
};

/** Status que NUNCA entram no cache (§6 + falhas temporárias). */
const NEVER_CACHED: ReadonlySet<ImportPreviewStatus> = new Set([
	'blocked_by_security',
	'timeout',
	'incompatible_response',
	'usage_limited',
]);

/**
 * Chave do cache: URL normalizada (rastreio removido, identidade de
 * variante preservada). URLs variantes diferentes ⇒ chaves diferentes.
 */
export function cacheKeyFor(url: string): string | null {
	try {
		return buildCompareKey(new URL(url));
	} catch {
		return null;
	}
}

export interface MetadataCacheOptions {
	maxEntries?: number;
	now?: () => number;
}

export interface MetadataCache {
	get(key: string): CacheEntry | undefined;
	set(key: string, entry: CacheEntry): void;
	delete(key: string): void;
	has(key: string): boolean;
	size(): number;
	clear(): void;
}

/**
 * LRU simples: Map preserva ordem de inserção; ao setar, remove o mais
 * antigo quando excede maxEntries; get movimenta para o fim (recente).
 */
export function createMetadataCache(opts: MetadataCacheOptions = {}): MetadataCache {
	const maxEntries = opts.maxEntries ?? 200;
	const now = opts.now ?? Date.now;
	const map = new Map<string, CacheEntry>();

	return {
		get(key) {
			const entry = map.get(key);
			if (!entry) return undefined;
			if (now() - entry.storedAt > entry.ttlMs) {
				map.delete(key); // expirada: remoção preguiçosa
				return undefined;
			}
			map.delete(key); // LRU: recente ao fim
			map.set(key, entry);
			return entry;
		},
		set(key, entry) {
			map.delete(key);
			map.set(key, entry);
			// Remoção de expiradas (varredura só quando estoura o limite).
			while (map.size > maxEntries) {
				const oldest = map.keys().next().value;
				if (oldest === undefined) break;
				map.delete(oldest);
			}
		},
		delete(key) {
			map.delete(key);
		},
		has(key) {
			return map.has(key);
		},
		size() {
			return map.size;
		},
		clear() {
			map.clear();
		},
	};
}

/** Armazenável somente quando há TTL definido e status não proibido. */
export function cacheableTtl(status: ImportPreviewStatus): number | undefined {
	if (NEVER_CACHED.has(status)) return undefined;
	return TTL_BY_STATUS[status];
}

// ============ Single-flight (deduplicação de requisições, §7) ============

export interface SingleFlight<T> {
	/** Compartilha a operação em andamento; limpa em sucesso E falha. */
	run(key: string, op: () => Promise<T>): Promise<T>;
	inFlightCount(): number;
}

export function createSingleFlight<T>(): SingleFlight<T> {
	const flights = new Map<string, Promise<T>>();
	return {
		run(key, op) {
			const existing = flights.get(key);
			if (existing) return existing;
			const promise = op().finally(() => {
				// Limpeza garantida após sucesso ou falha (sem promise permanente).
				if (flights.get(key) === promise) flights.delete(key);
			});
			flights.set(key, promise);
			return promise;
		},
		inFlightCount() {
			return flights.size;
		},
	};
}
