/**
 * Testes do pipeline de extração — fixtures fictícias, sem rede.
 * Evidência: prioridade por campo, conflitos, ambiguidade, sanitização.
 */

import { describe, expect, it } from 'vitest';
import { extractProductMetadata } from './extractor';
import { FIXTURES } from './fixtures';

function extract(html: string, url = 'https://lojaficticia.example/produto') {
	return extractProductMetadata({ html, originalUrl: url, finalUrl: url });
}

describe('Nível 1 — JSON-LD', () => {
	it('Product completo → status complete com rastreio json-ld', () => {
		const r = extract(FIXTURES.jsonLdFull);
		expect(r.metadata.title).toBe('Fritadeira Global AirFry 4.5L');
		expect(r.metadata.estimatedPriceInCents).toBe(129990);
		expect(r.metadata.currency).toBe('BRL');
		expect(r.metadata.sku).toBe('GF-45-azul');
		expect(r.metadata.gtin).toBe('7891234567895');
		expect(r.metadata.brand).toBe('Global');
		expect(r.metadata.mainImageUrl).toBe('https://cdn.lojaficticia.example/img/airfry-1.jpg');
		expect(r.metadata.additionalImageUrls).toEqual(['https://cdn.lojaficticia.example/img/airfry-2.jpg']);
		expect(r.metadata.storeAvailability).toBe('InStock');
		expect(r.status).toBe('complete');
		expect(r.fieldSources.title).toBe('json-ld');
		expect(r.fieldSources.estimatedPriceInCents).toBe('json-ld');
	});

	it('@graph com Offer referenciado por @id → resolve o preço', () => {
		const r = extract(FIXTURES.jsonLdGraph);
		expect(r.metadata.title).toBe('Cafeteira Compacta 300W');
		expect(r.metadata.estimatedPriceInCents).toBe(14950);
		expect(r.metadata.storeAvailability).toBe('OnlineOnly');
	});

	it('JSON-LD inválido → cai para OG (N2) e gera warning', () => {
		const r = extract(FIXTURES.jsonLdInvalid);
		expect(r.metadata.title).toBe('Quebrado — fallback OG');
		expect(r.fieldSources.title).toBe('open-graph');
		expect(r.warnings.some((w) => w.code === 'json_ld_invalid')).toBe(true);
	});

	it('Item List de recomendações NÃO vira produto principal', () => {
		const r = extract(FIXTURES.jsonLdMultipleBlocksWithRecommendations);
		expect(r.metadata.title).toBe('Liquidificador Turbo 1000W');
		expect(r.metadata.title).not.toContain('Recomendado');
	});

	it('ProductGroup → variantes preservadas (cor/voltagem não se misturam)', () => {
		const r = extract(FIXTURES.jsonLdProductGroup);
		const variants = r.metadata.variants;
		expect(Array.isArray(variants)).toBe(true);
		expect(variants).toHaveLength(2);
		expect(variants![0]?.name).toContain('127v');
		expect(variants![1]?.sku).toBe('PE-5L-v-220');
	});

	it('preço "R$ 1.299,90" (BR) → 129990', () => {
		const r = extract(FIXTURES.brPriceFormats);
		expect(r.metadata.estimatedPriceInCents).toBe(129990);
	});

	it('AggregateOffer (faixa) → preço AUSENTE + warning (nunca chute)', () => {
		const r = extract(FIXTURES.aggregateOfferOnly);
		expect(r.metadata.estimatedPriceInCents).toBeUndefined();
		expect(r.warnings.some((w) => w.code === 'ambiguous_price_range')).toBe(true);
	});
});

describe('Níveis 2–4 — fallbacks', () => {
	it('Open Graph → título/descrição/imagem/preço product:', () => {
		const r = extract(FIXTURES.openGraphOnly);
		expect(r.metadata.title).toBe('Mochila Urbana 25L');
		expect(r.metadata.estimatedPriceInCents).toBe(18990);
		expect(r.metadata.storeName).toBe('Loja Fictícia');
		expect(r.fieldSources.title).toBe('open-graph');
	});

	it('Twitter Card + meta description + canonical', () => {
		const r = extract(FIXTURES.twitterOnly);
		expect(r.metadata.title).toBe('Garrafa Térmica 1L — Aço Inox');
		expect(r.metadata.description).toBe('Mantém quente por 12h e frio por 24h.');
		expect(r.metadata.canonicalUrl).toBe('https://lojaficticia.example/garrafa-1l');
		expect(r.fieldSources.title).toBe('twitter-card');
	});

	it('microdata (itemprop) → título, imagem, preço', () => {
		const r = extract(FIXTURES.microdataOnly);
		expect(r.metadata.title).toBe('Conjunto Panelas Antiaderente 5 peças');
		expect(r.metadata.estimatedPriceInCents).toBe(24990);
		expect(r.fieldSources.title).toBe('microdata');
	});

	it('HTML mínimo → title via fallback html-meta (partial)', () => {
		const r = extract(FIXTURES.htmlMinimal);
		expect(r.metadata.title).toBe('Produto Sem Metadados');
		expect(r.fieldSources.title).toBe('html-meta');
		expect(r.status).toBe('partial');
	});
});

describe('Sanitização e conflitos', () => {
	it('conteúdo malicioso → texto simples, sem tags nem script', () => {
		const r = extract(FIXTURES.malicious);
		const title = r.metadata.title ?? '';
		expect(title).not.toContain('<');
		expect(title).not.toContain('script');
		expect(r.metadata.description ?? '').not.toContain('document.cookie');
		expect(r.metadata.title).not.toContain('<img');
	});

	it('preço JSON-LD (100) × OG (90) → mantém N1 + warning de revisão', () => {
		const r = extract(FIXTURES.conflictingPrices);
		expect(r.metadata.estimatedPriceInCents).toBe(10000);
		expect(r.fieldSources.estimatedPriceInCents).toBe('json-ld');
		expect(r.warnings.some((w) => w.code === 'manual_review_required' && w.field === 'estimatedPriceInCents')).toBe(true);
	});

	it('descrição com "a partir de" não gera preço inventado', () => {
		const r = extract(FIXTURES.ambiguousPrices);
		expect(r.metadata.estimatedPriceInCents).toBeUndefined();
	});

	it('imagens relativas → resolvidas contra a origem; duplicadas removidas', () => {
		const r = extract(FIXTURES.relativeImages);
		expect(r.metadata.mainImageUrl).toBe('https://lojaficticia.example/img/torradeira.jpg');
	});
});

describe('Contexto e loja bloqueante', () => {
	it('originalUrl/finalUrl/storeDomain sempre presentes', () => {
		const r = extractProductMetadata({ html: FIXTURES.jsonLdFull, originalUrl: 'https://lojaficticia.example/x?utm=a', finalUrl: 'https://lojaficticia.example/y' });
		expect(r.metadata.originalUrl).toBe('https://lojaficticia.example/x?utm=a');
		expect(r.metadata.finalUrl).toBe('https://lojaficticia.example/y');
		expect(r.metadata.storeDomain).toBe('lojaficticia.example');
	});

	it('página de CAPTCHA → store_blocked', () => {
		const r = extract(FIXTURES.captchaPage);
		expect(r.status).toBe('store_blocked');
		expect(r.metadata.title).toBeUndefined();
	});

	it('HTML vazio → unavailable', () => {
		const r = extract('');
		expect(r.status).toBe('unavailable');
	});
});
