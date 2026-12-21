/**
 * Testes do cache de metadados — §5/§6/§7 (LRU, TTL por resultado,
 * single-flight, chaves de variante). Dependências injetáveis (now).
 */

import { describe, expect, it } from 'vitest';
import {
	createMetadataCache,
	cacheKeyFor,
	cacheableTtl,
	createSingleFlight,
	TTL_BY_STATUS,
} from './metadata-cache';
import type { ProductMetadataResult } from '../types';

const DAY = 24 * 60 * 60 * 1000;

function fakeResult(status: ProductMetadataResult['status']): ProductMetadataResult {
	return { status, metadata: {}, fieldSources: {}, warnings: [], extractedAt: new Date(0).toISOString() };
}

describe('cacheKeyFor — URL normalizada (§5)', () => {
	it('rastreio removido: mesma página = mesma chave', () => {
		const a = cacheKeyFor('https://loja.example/p/1?utm_source=insta');
		const b = cacheKeyFor('https://loja.example/p/1');
		expect(a).toBe(b);
	});

	it('variantes diferentes = chaves diferentes (isolamento de variantes)', () => {
		const a = cacheKeyFor('https://loja.example/p/1?cor=azul&voltagem=127v');
		const b = cacheKeyFor('https://loja.example/p/1?cor=vermelho&voltagem=220v');
		expect(a).not.toBe(b);
	});

	it('URL inválida → null (nunca lança)', () => {
		expect(cacheKeyFor('não é URL')).toBeNull();
	});
});

describe('createMetadataCache — LRU + TTL por resultado (§6)', () => {
	it('miss → set → hit; expiração após TTL', () => {
		let t = 1_000_000;
		const cache = createMetadataCache({ now: () => t });
		cache.set('k', { result: fakeResult('complete'), storedAt: t, ttlMs: TTL_BY_STATUS.complete! });
		expect(cache.get('k')).toBeDefined();
		t += DAY - 1; // dentro de 24h
		expect(cache.get('k')).toBeDefined();
		t += 2; // expira
		expect(cache.get('k')).toBeUndefined();
		expect(cache.size()).toBe(0);
	});

	it('TTL por resultado: completa 24h, parcial 1h, store_blocked 2h, indisponível 10min', () => {
		expect(TTL_BY_STATUS.complete).toBe(24 * 60 * 60 * 1000);
		expect(TTL_BY_STATUS.partial).toBe(60 * 60 * 1000);
		expect(TTL_BY_STATUS.store_blocked).toBe(2 * 60 * 60 * 1000);
		expect(TTL_BY_STATUS.unavailable).toBe(10 * 60 * 1000);
	});

	it('falha temporária/segurança NÃO são armazenáveis (cacheableTtl → undefined)', () => {
		expect(cacheableTtl('timeout')).toBeUndefined();
		expect(cacheableTtl('blocked_by_security')).toBeUndefined();
		expect(cacheableTtl('incompatible_response')).toBeUndefined();
		expect(cacheableTtl('usage_limited')).toBeUndefined();
		expect(cacheableTtl('complete')).toBe(24 * 60 * 60 * 1000);
		expect(cacheableTtl('store_blocked')).toBe(2 * 60 * 60 * 1000);
	});

	it('limite máximo de entradas: mais antiga sai (LRU)', () => {
		const cache = createMetadataCache({ maxEntries: 3, now: () => 1_000 });
		for (const k of ['a', 'b', 'c', 'd']) {
			cache.set(k, { result: fakeResult('complete'), storedAt: 1_000, ttlMs: DAY });
		}
		expect(cache.size()).toBe(3);
		expect(cache.has('a')).toBe(false); // mais antiga removida
		expect(cache.has('d')).toBe(true);
	});

	it('get movimenta para o mais recente (LRU real, não FIFO)', () => {
		const cache = createMetadataCache({ maxEntries: 3, now: () => 1_000 });
		for (const k of ['a', 'b', 'c']) {
			cache.set(k, { result: fakeResult('complete'), storedAt: 1_000, ttlMs: DAY });
		}
		cache.get('a'); // 'a' volta a ser recente
		cache.set('d', { result: fakeResult('complete'), storedAt: 1_000, ttlMs: DAY });
		expect(cache.has('a')).toBe(true); // 'b' é a mais antiga
		expect(cache.has('b')).toBe(false);
	});

	it('delete e clear removem entradas', () => {
		const cache = createMetadataCache();
		cache.set('k', { result: fakeResult('partial'), storedAt: 0, ttlMs: 1000 });
		cache.delete('k');
		expect(cache.has('k')).toBe(false);
		cache.set('k2', { result: fakeResult('partial'), storedAt: 0, ttlMs: 1000 });
		cache.clear();
		expect(cache.size()).toBe(0);
	});
});

describe('single-flight — deduplicação de requisições (§7)', () => {
	it('10 chamadas simultâneas ⇒ 1 execução', async () => {
		const flight = createSingleFlight<string>();
		let runs = 0;
		const op = () => {
			runs++;
			return new Promise<string>((resolve) => setImmediate(() => resolve('x')));
		};
		const results = await Promise.all(Array.from({ length: 10 }, () => flight.run('mesma', op)));
		expect(runs).toBe(1);
		expect(results).toHaveLength(10);
		expect(flight.inFlightCount()).toBe(0); // limpeza após conclusão
	});

	it('falha em operação compartilhada: todas rejeitam e a fila limpa', async () => {
		const flight = createSingleFlight<string>();
		let runs = 0;
		const op = () => {
			runs++;
			return new Promise<string>((_resolve, reject) => setImmediate(() => reject(new Error('falhou'))));
		};
		const outcomes = await Promise.allSettled([flight.run('k', op), flight.run('k', op)]);
		expect(runs).toBe(1);
		expect(outcomes.every((o) => o.status === 'rejected')).toBe(true);
		expect(flight.inFlightCount()).toBe(0); // limpeza APÓS FALHA
	});

	it('chaves diferentes não se misturam', async () => {
		const flight = createSingleFlight<string>();
		let runs = 0;
		const op = () => {
			runs++;
			return new Promise<string>((resolve) => setImmediate(() => resolve('x')));
		};
		await Promise.all([flight.run('a', op), flight.run('b', op)]);
		expect(runs).toBe(2);
	});

	it('após conclusão, nova chamada executa de novo (sem promise permanente)', async () => {
		const flight = createSingleFlight<string>();
		let runs = 0;
		const op = () => {
			runs++;
			return Promise.resolve('x');
		};
		await flight.run('k', op);
		await flight.run('k', op);
		expect(runs).toBe(2);
	});
});
