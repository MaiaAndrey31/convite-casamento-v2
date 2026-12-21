import { describe, expect, it } from 'vitest';
import { isSafeExternalUrl, getSafeExternalUrl, getSafeImageUrl } from './public-url';

describe('isSafeExternalUrl', () => {
	it('aceita https e http', () => {
		expect(isSafeExternalUrl('https://loja.com/produto')).toBe(true);
		expect(isSafeExternalUrl('http://loja.com')).toBe(true);
	});
	it('rejeita javascript:, data: e vazio', () => {
		expect(isSafeExternalUrl('javascript:alert(1)')).toBe(false);
		expect(isSafeExternalUrl('data:image/png;base64,abc')).toBe(false);
		expect(isSafeExternalUrl('')).toBe(false);
		expect(isSafeExternalUrl('   ')).toBe(false);
	});
	it('rejeita credenciais embutidas e espaços', () => {
		expect(isSafeExternalUrl('https://user:pass@loja.com')).toBe(false);
		expect(isSafeExternalUrl('https://loja .com')).toBe(false);
	});
	it('getSafeExternalUrl normaliza e retorna null quando insegura', () => {
		expect(getSafeExternalUrl('https://loja.com/p')).toBe('https://loja.com/p');
		expect(getSafeExternalUrl('javascript:x')).toBeNull();
		expect(getSafeImageUrl('https://cdn.loja.com/img.webp')).toBe('https://cdn.loja.com/img.webp');
	});
});
