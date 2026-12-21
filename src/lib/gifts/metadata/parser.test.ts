/**
 * Testes do parser HTML — determinísticos, sobre as fixtures fictícias.
 */

import { describe, expect, it } from 'vitest';
import { parseHtml } from './parser';
import { FIXTURES } from './fixtures';

describe('parseHtml — title e metas', () => {
	it('extrai title', () => {
		const doc = parseHtml(FIXTURES.jsonLdFull);
		expect(doc.title).toBe('Fritadeira Global AirFry 4.5L — Loja Fictícia');
	});

	it('extrai metas name/property em caixa normalizada', () => {
		const doc = parseHtml(FIXTURES.openGraphOnly);
		const ogTitle = doc.metas.find((m) => m.key === 'og:title');
		expect(ogTitle?.content).toBe('Mochila Urbana 25L');
	});

	it('title ausente → null', () => {
		const doc = parseHtml('<html><head></head><body></body></html>');
		expect(doc.title).toBeNull();
	});
});

describe('parseHtml — canonical e JSON-LD', () => {
	it('extrai link canonical', () => {
		const doc = parseHtml(FIXTURES.twitterOnly);
		expect(doc.canonicalUrl).toBe('https://lojaficticia.example/garrafa-1l');
	});

	it('extrai um bloco JSON-LD completo', () => {
		const doc = parseHtml(FIXTURES.jsonLdFull);
		expect(doc.jsonLdBlocks).toHaveLength(1);
		expect(doc.jsonLdBlocks[0]).toContain('"@type":"Product"');
	});

	it('extrai MÚLTIPLOS blocos JSON-LD (ordem preservada)', () => {
		const doc = parseHtml(FIXTURES.jsonLdMultipleBlocksWithRecommendations);
		expect(doc.jsonLdBlocks).toHaveLength(2);
		expect(doc.jsonLdBlocks[0]).toContain('Liquidificador');
		expect(doc.jsonLdBlocks[1]).toContain('Recomendados');
	});

	it('bloco JSON-LD quebrado ainda é capturado como texto (validação é do extrator)', () => {
		const doc = parseHtml(FIXTURES.jsonLdInvalid);
		expect(doc.jsonLdBlocks).toHaveLength(1);
	});
});

describe('parseHtml — microdata', () => {
	it('extrai itens com itemprop name (texto), description (content) e image (src)', () => {
		const doc = parseHtml(FIXTURES.microdataOnly);
		const product = doc.microdata.find((i) => i.itemType === 'https://schema.org/Product');
		expect(product).toBeDefined();
		const name = product!.props.find((p) => p.prop === 'name');
		expect(name?.value).toBe('Conjunto Panelas Antiaderente 5 peças');
		const image = product!.props.find((p) => p.prop === 'image');
		expect(image?.value).toBe('https://cdn.lojaficticia.example/img/panelas.jpg');
	});

	it('extrai oferta aninhada (meta itemprop dentro de div itemscope)', () => {
		const doc = parseHtml(FIXTURES.microdataOnly);
		const all = doc.microdata.flatMap((i) => i.props.map((p) => `${p.prop}=${p.value}`));
		expect(all.some((s) => s.startsWith('price='))).toBe(true);
	});
});
