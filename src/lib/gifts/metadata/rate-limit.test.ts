/**
 * Testes do rate limiter por identidade/domínio (§8) — janela fixa,
 * relógio injetado (determinístico).
 */

import { describe, expect, it } from 'vitest';
import { createRateLimiter, createServiceRateLimiters } from './rate-limit';

const HOUR = 60 * 60 * 1000;

describe('createRateLimiter', () => {
	it('permite até max e bloqueia a seguir', () => {
		const limiter = createRateLimiter({ windowMs: HOUR, maxPerWindow: 3 });
		expect([1, 2, 3].map(() => limiter.allow('uid:admin1'))).toEqual([true, true, true]);
		expect(limiter.allow('uid:admin1')).toBe(false);
	});

	it('janela independente por chave (identidades não se confundem)', () => {
		const limiter = createRateLimiter({ windowMs: HOUR, maxPerWindow: 1 });
		expect(limiter.allow('uid:a')).toBe(true);
		expect(limiter.allow('uid:b')).toBe(true);
		expect(limiter.allow('uid:a')).toBe(false);
	});

	it('janela deslizante: após windowMs, contador zera', () => {
		let t = 0;
		const limiter = createRateLimiter({ windowMs: HOUR, maxPerWindow: 2, now: () => t });
		expect(limiter.allow('k')).toBe(true);
		expect(limiter.allow('k')).toBe(true);
		expect(limiter.allow('k')).toBe(false);
		t += HOUR + 1;
		expect(limiter.allow('k')).toBe(true);
	});

	it('reset limpa a janela', () => {
		const limiter = createRateLimiter({ windowMs: HOUR, maxPerWindow: 1 });
		limiter.allow('k');
		expect(limiter.allow('k')).toBe(false);
		limiter.reset('k');
		expect(limiter.allow('k')).toBe(true);
	});

	it('countFor reflete o uso atual', () => {
		const limiter = createRateLimiter({ windowMs: HOUR, maxPerWindow: 5 });
		limiter.allow('k');
		limiter.allow('k');
		expect(limiter.countFor('k')).toBe(2);
	});
});

describe('createServiceRateLimiters — limites do serviço', () => {
	it('admin: 30/hora; convidado: 10/hora; domínio: 10/hora', () => {
		const l = createServiceRateLimiters();
		for (let i = 0; i < 30; i++) expect(l.admin.allow(`admin:${i}`)).toBe(true);
		expect(l.admin.allow('admin:extra')).toBe(true); // chave diferente tem a própria janela
		for (let i = 0; i < 10; i++) expect(l.guest.allow(`guest:${i}`)).toBe(true);
		for (let i = 0; i < 10; i++) expect(l.byDomain.allow(`domain:${i}`)).toBe(true);
	});

	it('identidade vs domínio são independentes', () => {
		const l = createServiceRateLimiters();
		l.admin.allow('admin:x');
		l.byDomain.allow('domain:loja.example');
		// esgota domínio com outra identidade → admin ainda livre
		for (let i = 0; i < 10; i++) l.byDomain.allow('domain:loja.example');
		expect(l.byDomain.allow('domain:loja.example')).toBe(false);
		expect(l.admin.allow('admin:y')).toBe(true);
	});
});
