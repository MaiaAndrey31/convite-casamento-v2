/**
 * Política de atualização de metadados — §9.
 *
 * Merge EXPLÍCITO por campo. Toda atualização exige que a UI (ETAPA 06)
 * mostre valor atual × novo valor e que o administrador ESCOLHA os
 * campos. Campos com origem 'admin' NUNCA são sobrescritos por uma
 * re-extração, mesmo que o admin peça em lote — exige decisão campo a
 * campo (a escolha é registrada em `selectedFields`).
 *
 * Campos NEVER-TOUCH (nunca saem deste contrato): categoryId,
 * desiredQuantity, sortOrder, publicationStatus, featured, version,
 * reservas, compras, auditoria.
 */

import type { MetadataFieldKey } from './types';

/** Campos de produto atualizáveis via re-extração. */
export const MERGEABLE_FIELDS = [
	'title',
	'description',
	'mainImageUrl',
	'additionalImageUrls',
	'estimatedPriceInCents',
	'currency',
	'storeName',
	'canonicalUrl',
	'brand',
	'model',
	'sku',
	'gtin',
	'variants',
	'storeAvailability',
] as const satisfies readonly MetadataFieldKey[];

export type MergeableField = (typeof MERGEABLE_FIELDS)[number];

/** Origem conhecida de cada campo do presente cadastrado. */
export type FieldOrigin = 'imported' | 'admin' | 'missing';

/** Linha da tabela de merge que a futura UI apresenta. */
export interface MergeFieldRow {
	field: MergeableField;
	/** Valor atualmente cadastrado (ou ausente). */
	currentValue: unknown;
	/** Valor encontrado na nova extração (ou ausente). */
	newValue: unknown;
	/** Origem do valor atual: importado ou editado pelo admin. */
	currentOrigin: FieldOrigin;
	/** A nova extração difere do valor atual? */
	differing: boolean;
	/** O valor atual foi editado manualmente → update exige seleção explícita. */
	protectsAgainstBulkUpdate: boolean;
}

export interface MergeProposal {
	rows: MergeFieldRow[];
	/** Campos que a UI pré-marca como sugeridos (só importados não-manuais). */
	suggestedFields: MergeableField[];
	/** Campos com divergência de identificadores → revisão manual. */
	conflictingFields: MergeableField[];
}

export interface ApplyMergeInput {
	proposal: MergeProposal;
	/** Campos escolhidos pelo administrador (subconjeto de mergeable). */
	selectedFields: MergeableField[];
	/** Mapa de origem mantido pela ETAPA 06 após a atualização. */
	setOrigin(field: MergeableField, origin: 'imported' | 'admin'): void;
}

export interface ApplyMergeResult {
	updated: Partial<Record<MergeableField, unknown>>;
	rejected: MergeableField[];
}

function deepEqual(a: unknown, b: unknown): boolean {
	return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

/** Constrói a proposta de merge (pura, testável). */
export function buildMergeProposal(
	current: Partial<Record<MergeableField, unknown>>,
	origins: Partial<Record<MergeableField, FieldOrigin>>,
	extracted: Partial<Record<MetadataFieldKey, unknown>>,
): MergeProposal {
	const rows: MergeFieldRow[] = [];
	const suggestedFields: MergeableField[] = [];
	const conflictingFields: MergeableField[] = [];

	for (const field of MERGEABLE_FIELDS) {
		const currentValue = current[field];
		const newValue = extracted[field];
		if (newValue === undefined || newValue === null) continue; // nada novo para o campo
		const origin = origins[field] ?? (current[field] !== undefined ? 'imported' : 'missing');
		const differing = !deepEqual(currentValue, newValue);
		const row: MergeFieldRow = {
			field,
			currentValue,
			newValue,
			currentOrigin: differing ? origin : origin === 'admin' ? 'admin' : 'imported',
			differing,
			protectsAgainstBulkUpdate: origin === 'admin' && differing,
		};
		rows.push(row);
		if (!differing) continue;
		if (origin === 'admin') {
			conflictingFields.push(field); // edição manual × novo valor → revisão
		} else {
			suggestedFields.push(field);
		}
	}
	return { rows, suggestedFields, conflictingFields };
}

/**
 * Aplica o merge: SOMENTE campos em selectedFields são atualizados.
 * Campos com origem 'admin' exigem seleção EXPLÍCITA (a UI deve
 * confirmar; aqui a proteção é a lista selectedFields + origem).
 */
export function applyMerge(input: ApplyMergeInput): ApplyMergeResult {
	const allowed = new Set<MergeableField>(input.selectedFields);
	const updated: Partial<Record<MergeableField, unknown>> = {};
	const rejected: MergeableField[] = [];

	for (const row of input.proposal.rows) {
		if (!allowed.has(row.field)) {
			if (row.differing) rejected.push(row.field);
			continue;
		}
		if (row.protectsAgainstBulkUpdate && !input.selectedFields.includes(row.field)) {
			rejected.push(row.field);
			continue;
		}
		updated[row.field] = row.newValue;
		input.setOrigin(row.field, 'imported');
	}
	return { updated, rejected };
}
