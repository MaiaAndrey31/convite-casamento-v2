/**
 * Repositório de Categorias de Presentes (bloco 04.3, §6.2)
 *
 * Categorias vivem no Firestore (gerenciáveis pelo admin), não em código.
 * `slug` único por evento (validado na criação; renomeação checa conflito).
 * Custo: listagem = 1 consulta por evento (pequena); sem paginação
 * necessária nessa escala.
 */

import { GIFT_COLLECTIONS } from '@/lib/gifts/collections';
import { fromCategoryDoc } from '@/lib/gifts/mappers';
import type { GiftCategory } from '@/lib/gifts/types';

function categoriesCol(eventId: string) {
	return import('@/lib/firebase/admin').then(({ adminDb }) =>
		adminDb.collection(GIFT_COLLECTIONS.events).doc(eventId).collection(GIFT_COLLECTIONS.categories),
	);
}

export async function listCategories(eventId: string, onlyActive = false): Promise<GiftCategory[]> {
	const col = await categoriesCol(eventId);
	// Ordenação em memória (catálogo pequeno) — evita índice composto extra.
	const snap = onlyActive ? await col.where('active', '==', true).get() : await col.get();
	return snap.docs
		.map((d) => fromCategoryDoc(d.id, d.data() as Record<string, unknown>))
		.sort((a, b) => a.sortOrder - b.sortOrder);
}

export async function getCategoryBySlug(eventId: string, slug: string): Promise<GiftCategory | null> {
	const col = await categoriesCol(eventId);
	const snap = await col.where('slug', '==', slug).limit(1).get();
	if (snap.empty) return null;
	const d = snap.docs[0]!;
	return fromCategoryDoc(d.id, d.data() as Record<string, unknown>);
}

export interface CategoryWriteResult {
	success: boolean;
	categoryId?: string;
	error?: string;
}

export async function createCategory(
	eventId: string,
	data: { name: string; slug: string; description?: string; icon?: string; sortOrder: number; active: boolean },
): Promise<CategoryWriteResult> {
	try {
		const col = await categoriesCol(eventId);
		const existing = await col.where('slug', '==', data.slug).limit(1).get();
		if (!existing.empty) return { success: false, error: 'Já existe uma categoria com este identificador (slug).' };

		const { Timestamp } = await import('firebase-admin/firestore');
		const ref = col.doc();
		await ref.set({
			eventId,
			name: data.name,
			slug: data.slug,
			description: data.description ?? '',
			icon: data.icon ?? '',
			sortOrder: data.sortOrder,
			active: data.active,
			createdAt: Timestamp.now(),
			updatedAt: Timestamp.now(),
		});
		return { success: true, categoryId: ref.id };
	} catch (e) {
		const message = e instanceof Error ? e.message : 'Erro desconhecido';
		console.error('[GiftCategoryRepository] createCategory:', message);
		return { success: false, error: message };
	}
}

export async function updateCategory(
	eventId: string,
	categoryId: string,
	patch: Record<string, unknown>,
): Promise<CategoryWriteResult> {
	try {
		if ('eventId' in patch || 'createdAt' in patch) {
			return { success: false, error: 'Campos internos não editáveis.' };
		}
		const col = await categoriesCol(eventId);
		const ref = col.doc(categoryId);
		const doc = await ref.get();
		if (!doc.exists) return { success: false, error: 'Categoria não encontrada.' };

		if (typeof patch.slug === 'string' && patch.slug !== doc.data()?.slug) {
			const clash = await col.where('slug', '==', patch.slug).limit(1).get();
			if (!clash.empty && clash.docs[0]!.id !== categoryId) {
				return { success: false, error: 'Já existe uma categoria com este identificador (slug).' };
			}
		}
		const { FieldValue } = await import('firebase-admin/firestore');
		await ref.update({ ...patch, updatedAt: FieldValue.serverTimestamp() });
		return { success: true, categoryId };
	} catch (e) {
		const message = e instanceof Error ? e.message : 'Erro desconhecido';
		console.error('[GiftCategoryRepository] updateCategory:', message);
		return { success: false, error: message };
	}
}