/**
 * Testes do validador de URLs (§7.1/§7.4) — puros, sem rede.
 */

import { describe, expect, it } from 'vitest';
import { validatePublicHttpUrl, resolveRedirectTarget } from './url-validator';
import { GiftMetadataError } from '../errors';

function code(fn: () => unknown): string | undefined {
	try {
		fn();
		return undefined;
	} catch (e) {
		return e instanceof GiftMetadataError ? e.code : `OUTRO:${(e as Error).name}`;
	}
}

describe('validatePublicHttpUrl — protocolos', () => {
	it('aceita https e http', () => {
		expect(validatePublicHttpUrl('https://loja.example/produto/1').protocol).toBe('https:');
		expect(validatePublicHttpUrl('http://loja.example/produto/1').protocol).toBe('http:');
	});

	it.each([
		'file:///etc/passwd',
		'ftp://loja.example/arquivo',
		'data:text/html;base64,PHNjcmlwdD4=',
		'javascript:alert(1)',
		'gopher://loja.example/',
		'blob:https://loja.example/abc',
		'ws://loja.example/socket',
	])('rejeita protocolo proibido: %s', (url) => {
		expect(code(() => validatePublicHttpUrl(url))).toBe('UNSUPPORTED_PROTOCOL');
	});

	it('rejeita URL relativa e vazia', () => {
		expect(code(() => validatePublicHttpUrl('/caminho/relativo'))).toBe('INVALID_URL');
		expect(code(() => validatePublicHttpUrl('   '))).toBe('INVALID_URL');
		expect(code(() => validatePublicHttpUrl('não é uma URL'))).toBe('INVALID_URL');
	});
});

describe('validatePublicHttpUrl — credenciais e portas', () => {
	it('rejeita credenciais embutidas', () => {
		expect(code(() => validatePublicHttpUrl('https://user:pass@loja.example/'))).toBe('CREDENTIALS_IN_URL');
		expect(code(() => validatePublicHttpUrl('https://user@loja.example/'))).toBe('CREDENTIALS_IN_URL');
	});

	it('aceita portas padrão e ausentes', () => {
		expect(validatePublicHttpUrl('https://loja.example/').port).toBe('');
		expect(validatePublicHttpUrl('https://loja.example:443/').port).toBe('');
		expect(validatePublicHttpUrl('http://loja.example:80/').port).toBe('');
	});

	it('rejeita portas não autorizadas', () => {
		expect(code(() => validatePublicHttpUrl('https://loja.example:8443/'))).toBe('PORT_NOT_ALLOWED');
		expect(code(() => validatePublicHttpUrl('http://loja.example:9099/'))).toBe('PORT_NOT_ALLOWED');
	});

	it('rejeita caracteres de controle (evita bypass por tab/newline)', () => {
		expect(code(() => validatePublicHttpUrl('https://lo\nja.example/'))).toBe('INVALID_URL');
	});
});

describe('resolveRedirectTarget', () => {
	it('resolve Location relativo contra a base', () => {
		const base = new URL('https://loja.example/produto');
		expect(resolveRedirectTarget(base, '/novo').href).toBe('https://loja.example/novo');
		expect(resolveRedirectTarget(base, 'https://outra.example/x').href).toBe('https://outra.example/x');
	});

	it('Location inválido → INVALID_URL', () => {
		const base = new URL('https://loja.example/');
		expect(code(() => resolveRedirectTarget(base, 'http://:::'))).toBe('INVALID_URL');
	});
});
