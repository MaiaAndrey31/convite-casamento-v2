/**
 * Testes do normalizador de URLs — §6 (relativas, compareKey, identidade).
 */

import { describe, expect, it } from 'vitest';
import { normalizeReferencedUrl, buildCompareKey } from './url-normalizer';

const PAGE = 'https://lojaficticia.example';

describe('normalizeReferencedUrl', () => {
	it('resolve relativa contra a origem', () => {
		expect(normalizeReferencedUrl('/img/produto.jpg', PAGE).href).toBe('https://lojaficticia.example/img/produto.jpg');
		expect(normalizeReferencedUrl('img/x.jpg', `${PAGE}/p/1`).href).toBe('https://lojaficticia.example/p/img/x.jpg');
	});

	it('mantém URL absoluta válida', () => {
		expect(normalizeReferencedUrl('https://cdn.example/x.jpg', PAGE).valid).toBe(true);
	});

	it('rejeita protocolos inseguros', () => {
		expect(normalizeReferencedUrl('javascript:alert(1)', PAGE).valid).toBe(false);
		expect(normalizeReferencedUrl('data:text/html,x', PAGE).valid).toBe(false);
		expect(normalizeReferencedUrl('ftp://cdn.example/x', PAGE).valid).toBe(false);
	});

	it('rejeita credenciais embutidas e vazio', () => {
		expect(normalizeReferencedUrl('https://u:p@cdn.example/x', PAGE).valid).toBe(false);
		expect(normalizeReferencedUrl('', PAGE).valid).toBe(false);
	});
});

describe('buildCompareKey — remove rastreio, preserva identidade', () => {
	it('remove utm e identificadores de campanha', () => {
		const a = new URL('https://lojaficticia.example/p/1?utm_source=insta&gclid=abc');
		const b = new URL('https://lojaficticia.example/p/1');
		expect(buildCompareKey(a)).toBe(buildCompareKey(b));
	});

	it('preserva parâmetros de identidade de variante (cor/voltagem)', () => {
		const a = new URL('https://lojaficticia.example/p/1?cor=azul&voltagem=127v');
		const b = new URL('https://lojaficticia.example/p/1?cor=vermelho&voltagem=220v');
		expect(buildCompareKey(a)).not.toBe(buildCompareKey(b));
		expect(buildCompareKey(a)).toContain('cor=azul');
	});

	it('preserva sku/modelo', () => {
		const a = new URL('https://lojaficticia.example/p/1?sku=GF-45-azul');
		// chave em minúsculas; valor preservado como declarado
		expect(buildCompareKey(a)).toContain('sku=GF-45-azul');
	});

	it('ordena parâmetros preservados (estável)', () => {
		const a = new URL('https://lojaficticia.example/p/1?cor=azul&size=g');
		const b = new URL('https://lojaficticia.example/p/1?size=g&cor=azul');
		expect(buildCompareKey(a)).toBe(buildCompareKey(b));
	});

	it('ignora hash e porta padrão', () => {
		const a = new URL('https://lojaficticia.example/p/1#topo');
		const b = new URL('https://lojaficticia.example/p/1');
		expect(buildCompareKey(a)).toBe(buildCompareKey(b));
	});
});
