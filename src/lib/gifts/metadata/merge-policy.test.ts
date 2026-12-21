/**
 * Testes da política de merge — §9 (preservação de alterações manuais).
 */

import { describe, expect, it } from 'vitest';
import { buildMergeProposal, applyMerge, MERGEABLE_FIELDS } from './merge-policy';

describe('buildMergeProposal', () => {
	it('campo novo (missing) → sugerido', () => {
		const p = buildMergeProposal({}, {}, { title: 'Fritadeira AirFry' });
		const row = p.rows.find((r) => r.field === 'title')!;
		expect(row.currentOrigin).toBe('missing');
		expect(row.differing).toBe(true);
		expect(p.suggestedFields).toContain('title');
	});

	it('campo importado que mudou → sugerido (não protege)', () => {
		const p = buildMergeProposal({ title: 'Velho' }, { title: 'imported' }, { title: 'Novo' });
		const row = p.rows.find((r) => r.field === 'title')!;
		expect(row.protectsAgainstBulkUpdate).toBe(false);
		expect(p.suggestedFields).toContain('title');
	});

	it('campo EDITADO PELO ADMIN que mudou → protegido + revisão', () => {
		const p = buildMergeProposal({ title: 'Meu título' }, { title: 'admin' }, { title: 'Novo da loja' });
		const row = p.rows.find((r) => r.field === 'title')!;
		expect(row.protectsAgainstBulkUpdate).toBe(true);
		expect(p.conflictingFields).toContain('title');
		expect(p.suggestedFields).not.toContain('title');
	});

	it('campo ausente na extração não gera linha', () => {
		const p = buildMergeProposal({ title: 'X' }, {}, {});
		expect(p.rows).toHaveLength(0);
	});

	it('valores idênticos → differing=false', () => {
		const p = buildMergeProposal({ title: 'Igual' }, { title: 'imported' }, { title: 'Igual' });
		expect(p.rows[0]!.differing).toBe(false);
		expect(p.suggestedFields).toHaveLength(0);
	});

	it('campos internos do presente NÃO estão no contrato (never-touch)', () => {
		for (const forbidden of ['categoryId', 'desiredQuantity', 'sortOrder', 'publicationStatus', 'version', 'featured']) {
			expect(MERGEABLE_FIELDS as readonly string[]).not.toContain(forbidden);
		}
	});
});

describe('applyMerge — atualização explícita por campo', () => {
	it('somente campos selecionados são atualizados; demais divergentes são rejeitados', () => {
		const proposal = buildMergeProposal(
			{ title: 'A', description: 'B' },
			{ title: 'imported', description: 'imported' },
			{ title: 'A2', description: 'B2' },
		);
		const origins: Record<string, string> = {};
		const r = applyMerge({
			proposal,
			selectedFields: ['title'],
			setOrigin: (f, o) => {
				origins[f] = o;
			},
		});
		expect(r.updated).toEqual({ title: 'A2' });
		expect(r.rejected).toEqual(['description']);
		expect(origins['title']).toBe('imported');
	});

	it('campo protegido (admin) só entra com seleção EXPLÍCITA', () => {
		const proposal = buildMergeProposal({ title: 'Meu' }, { title: 'admin' }, { title: 'Loja' });
		const r = applyMerge({ proposal, selectedFields: ['title'], setOrigin: () => undefined });
		expect(r.updated).toEqual({ title: 'Loja' });
	});

	it('lista vazia → nada atualizado, divergências rejeitadas', () => {
		const proposal = buildMergeProposal({ title: 'A' }, { title: 'imported' }, { title: 'B' });
		const r = applyMerge({ proposal, selectedFields: [], setOrigin: () => undefined });
		expect(r.updated).toEqual({});
		expect(r.rejected).toContain('title');
	});
});
