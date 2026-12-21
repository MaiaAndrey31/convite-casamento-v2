/**
 * Product Matcher — comparação determinística (§10–§15).
 *
 * Complementar à associação via giftId. NUNCA usa IA generativa,
 * percentuais de confiança ou similaridade textual pura; a mesma
 * entrada produz sempre a mesma classificação.
 *
 * Hierarquia de evidências (§11):
 * - FORTE: GTIN/EAN válido (dígito verificador) compatível;
 *   SKU dentro da MESMA loja; marca+modelo; variante identificada.
 * - COMPLEMENTAR: título normalizado, voltagem, capacidade, cor,
 *   quantidade de peças/unidades, modelo.
 * - PREÇO NUNCA é identificador. SKU entre lojas diferentes NÃO é
 *   conclusivo. URL igual não é garantia (variante pode diferir).
 *
 * Divergência comprovada (ambos lados têm o atributo e diferem) é
 * conflito. Ausência em um lado é "informação insuficiente" — nunca
 * presumir incompatibilidade.
 */

import type { GiftProductMatchStatus } from '../types';
import type { ProductVariantMetadata } from './types';

/** Atributo crítico cujo conflito derruba a equivalência. */
const CRITICAL_ATTRIBUTES = ['voltagem', 'capacidade', 'peças', 'cor', 'gtin'] as const;

export type MatchAttributeKey = (typeof CRITICAL_ATTRIBUTES)[number] | 'marca' | 'modelo' | 'titulo' | 'sku';

export interface MatchEvidence {
	attribute: MatchAttributeKey;
	/** Valor no produto cadastrado. */
	registered: string;
	/** Valor no produto declarado/extraído. */
	declared: string;
	/** Força da evidência. */
	strength: 'strong' | 'complementary';
}

export interface ProductMatchResult {
	status: GiftProductMatchStatus;
	matchedAttributes: MatchEvidence[];
	conflictingAttributes: MatchEvidence[];
	/** Atributos relevantes ausentes em pelo menos um lado. */
	missingAttributes: string[];
	requiresManualReview: boolean;
}

/** Produtos comparáveis: subconjeto de ProductMetadata normalizado. */
export interface ComparableProduct {
	title?: string;
	brand?: string;
	model?: string;
	sku?: string;
	gtin?: string;
	storeDomain?: string;
	variants?: ProductVariantMetadata[];
	/** Atributos estruturados (voltagem, capacidade, peças…) quando conhecidos. */
	attributes?: Record<string, string>;
}

// ============ GTIN (dígito verificador GS1) ============

/** Valida GTIN-8/12/13/14 por dígito verificador mod-10. */
export function isValidGtin(raw: string): boolean {
	const digits = raw.replace(/[\s-]/g, '');
	if (!/^\d{8}$|^\d{12,14}$/.test(digits)) return false;
	let sum = 0;
	let weight = 3; // da direita para a esquerda: 3, 1, 3, 1…
	for (let i = digits.length - 2; i >= 0; i--) {
		sum += Number(digits[i]) * weight;
		weight = weight === 3 ? 1 : 3;
	}
	const check = (10 - (sum % 10)) % 10;
	return check === Number(digits[digits.length - 1]);
}

// ============ Extração de atributos críticos do texto ============

/** Extrai voltagem de um texto livre ("127v", "bivolt", "110/220v"). */
export function extractVoltage(text: string): string | null {
	const t = text.toLowerCase();
	if (/bivolt|bi[- ]volts|\b110\s*\/\s*220|\b220\s*\/\s*110/.test(t)) return 'bivolt';
	const m = t.match(/\b(127|220|110)\s*v\b/);
	return m ? `${m[1]}v` : null;
}

/** Extrai capacidade ("4,5 l", "5l", "250ml", "32gb"). */
export function extractCapacity(text: string): string | null {
	const t = text.toLowerCase().replace(',', '.');
	const m = t.match(/\b(\d+(?:\.\d+)?)\s*(ml|l|gb|tb)\b/);
	return m ? `${m[1]}${m[2]}` : null;
}

/** Extrai quantidade de peças ("5 peças", "conjunto com 6"). */
export function extractPieceCount(text: string): string | null {
	const t = text.toLowerCase();
	const m = t.match(/\b(\d+)\s*(pe[çc]as|peças|itens|unidades|un)\b/);
	return m ? `${m[1]}` : null;
}

function normalizeTitle(title: string): string {
	return title
		.toLowerCase()
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.replace(/[^\p{L}\p{N}\s]/gu, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}

function collectComparable(p: ComparableProduct): Map<MatchAttributeKey, { value: string; strength: 'strong' | 'complementary' }> {
	const map = new Map<MatchAttributeKey, { value: string; strength: 'strong' | 'complementary' }>();
	const add = (key: MatchAttributeKey, value: string | undefined, strength: 'strong' | 'complementary') => {
		if (value !== undefined && value.trim() !== '') map.set(key, { value: value.trim(), strength });
	};
	const titleSrc = p.title ?? '';
	add('gtin', p.gtin, 'strong');
	add('sku', p.sku, 'strong'); // lojas diferentes rebaixam a força depois
	add('marca', p.brand, 'strong');
	add('modelo', p.model, 'strong');
	add('titulo', p.title, 'complementary');
	const attrs = p.attributes ?? {};
	add('voltagem', attrs['voltagem'] ?? extractVoltage(titleSrc) ?? undefined, 'complementary');
	add('capacidade', attrs['capacidade'] ?? extractCapacity(titleSrc) ?? undefined, 'complementary');
	add('peças', attrs['pecas'] ?? attrs['unidades'] ?? extractPieceCount(titleSrc) ?? undefined, 'complementary');
	add('cor', attrs['cor'] ?? attrs['color'] ?? undefined, 'complementary');
	// Variantes: qualquer atributo de variante entra como证据 complementar.
	if (Array.isArray(p.variants)) {
		for (const v of p.variants) {
			if (v.attributes) {
				for (const [k, val] of Object.entries(v.attributes)) {
					if (/voltagem|volt/i.test(k)) add('voltagem', val, 'complementary');
					if (/cor|color/i.test(k)) add('cor', val, 'complementary');
				}
			}
			if (v.name) {
				const v127 = extractVoltage(v.name);
				if (v127) add('voltagem', v127, 'complementary');
				const cap = extractCapacity(v.name);
				if (cap) add('capacidade', cap, 'complementary');
			}
		}
	}
	return map;
}

/** Compara um produto cadastrado × um declarado. Determinístico. */
export function matchProducts(registered: ComparableProduct, declared: ComparableProduct): ProductMatchResult {
	const a = collectComparable(registered);
	const b = collectComparable(declared);
	const matched: MatchEvidence[] = [];
	const conflicting: MatchEvidence[] = [];
	const missing: string[] = [];

	for (const key of CRITICAL_ATTRIBUTES) {
		const av = a.get(key);
		const bv = b.get(key);
		if (!av || !bv) {
			missing.push(key);
			continue;
		}
		if (av.value === bv.value) {
			matched.push({ attribute: key, registered: av.value, declared: bv.value, strength: av.strength });
		} else {
			conflicting.push({ attribute: key, registered: av.value, declared: bv.value, strength: av.strength });
		}
	}

	// Marca + modelo (fortes). SKU: forte SOMENTE na mesma loja.
	for (const key of ['marca', 'modelo'] as const) {
		const av = a.get(key);
		const bv = b.get(key);
		if (!av || !bv) {
			missing.push(key);
			continue;
		}
		if (av.value.toLowerCase() === bv.value.toLowerCase()) {
			matched.push({ attribute: key, registered: av.value, declared: bv.value, strength: 'strong' });
		} else {
			conflicting.push({ attribute: key, registered: av.value, declared: bv.value, strength: 'strong' });
		}
	}
	// SKU: mesma loja = evidência forte; lojas diferentes = não conclusiva.
	const skuA = a.get('sku');
	const skuB = b.get('sku');
	const sameStore =
		registered.storeDomain !== undefined &&
		registered.storeDomain === declared.storeDomain;
	if (skuA && skuB) {
		if (skuA.value === skuB.value) {
			matched.push({
				attribute: 'sku',
				registered: skuA.value,
				declared: skuB.value,
				strength: sameStore ? 'strong' : 'complementary', // lojas diferentes ≠ prova
			});
		} else if (sameStore) {
			conflicting.push({ attribute: 'sku', registered: skuA.value, declared: skuB.value, strength: 'strong' });
		} else {
			missing.push('sku'); // lojas diferentes: SKU divergente não prova nada
		}
	} else if (!skuA || !skuB) {
		missing.push('sku');
	}

	// Título: complementar — normalizado; divergência NÃO derruba sozinho.
	const titleA = a.get('titulo');
	const titleB = b.get('titulo');
	if (titleA && titleB) {
		const na = normalizeTitle(titleA.value);
		const nb = normalizeTitle(titleB.value);
		if (na === nb || na.includes(nb) || nb.includes(na)) {
			matched.push({ attribute: 'titulo', registered: titleA.value, declared: titleB.value, strength: 'complementary' });
		}
	} else {
		missing.push('titulo');
	}

	// GTIN: se presente em um lado, PRECISA ter dígito verificador válido.
	let gtinStrongMatch = false;
	let gtinInvalid = false;
	const gtinA = a.get('gtin');
	const gtinB = b.get('gtin');
	if (gtinA || gtinB) {
		const validA = gtinA ? isValidGtin(gtinA.value) : undefined;
		const validB = gtinB ? isValidGtin(gtinB.value) : undefined;
		if (validA === false || validB === false) gtinInvalid = true;
		if (gtinA && gtinB && validA !== false && validB !== false) {
			gtinStrongMatch = gtinA.value === gtinB.value;
		}
	}

	// ============ Classificação (§13) ============
	const criticalConflict = conflicting.some((c) => (CRITICAL_ATTRIBUTES as readonly string[]).includes(c.attribute));
	// Evidência forte estrutural (identificadores, sem título).
	const structuralStrong = matched.filter((m) => m.strength === 'strong' && m.attribute !== 'titulo');

	let status: GiftProductMatchStatus;
	let requiresManualReview = false;

	if (gtinA || gtinB) {
		if (gtinInvalid && !gtinStrongMatch) {
			// GTIN presente mas inválido/divergente: não há evidência forte válida.
			status = 'needs_review';
			requiresManualReview = true;
		} else if (gtinStrongMatch && criticalConflict) {
			// Identificador forte × atributo crítico divergente = conflito de evidências.
			status = 'needs_review';
			requiresManualReview = true;
		} else if (gtinStrongMatch && !criticalConflict) {
			status = 'matched'; // GTIN válido idêntico, sem conflito crítico
		} else {
			// GTIN divergente entre lados (ou forte contradizendo): revisão.
			status = 'needs_review';
			requiresManualReview = true;
		}
	} else if (criticalConflict) {
		// Divergência CRÍTICA comprovada (ambos lados têm o atributo e diferem).
		status = 'mismatch';
	} else if (structuralStrong.length >= 2) {
		status = 'matched';
	} else if (structuralStrong.length === 1) {
		status = 'probable';
	} else if (missing.length >= 3) {
		status = 'unverified'; // identificadores insuficientes
	} else {
		status = 'needs_review';
		requiresManualReview = true;
	}

	return {
		status,
		matchedAttributes: matched,
		conflictingAttributes: conflicting,
		missingAttributes: missing,
		requiresManualReview,
	};
}
