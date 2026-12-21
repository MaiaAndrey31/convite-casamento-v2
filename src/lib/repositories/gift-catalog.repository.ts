/**
 * Repositório de Catálogo de Presentes (bloco 04.3)
 *
 * Consultas em escala de catálogo de casamento (dezenas de presentes por
 * evento): listagens paginam em memória após UMA consulta por presente-
 * filtro — sem N+1. NUNCA carrega histórico de reservas/compras aqui
 * (isso é responsabilidade de gift-registry.repository.ts, por gift).
 *
 * Mutações NÃO transacionais (criação, edição de campos não-quantidade,
 * publicação) gravam auditoria após sucesso. Alterações de
 * desiredQuantity vivem no serviço transacional (bloco 04.4).
 */

import { GIFT_COLLECTIONS } from '@/lib/gifts/collections';
import { fromGiftDoc } from '@/lib/gifts/mappers';
import { assertGiftPublicationTransition } from '@/lib/gifts/state-machine';
import { writeGiftAudit } from './gift-audit.repository';
import type { Gift, GiftPublicationStatus } from '@/lib/gifts/types';

async function giftCol(eventId: string) {
	const { adminDb } = await import('@/lib/firebase/admin');
	return adminDb.collection(GIFT_COLLECTIONS.events).doc(eventId).collection(GIFT_COLLECTIONS.gifts);
}

export async function getGift(eventId: string, giftId: string): Promise<Gift | null> {
	const { adminDb } = await import('@/lib/firebase/admin');
	const doc = await adminDb.collection(GIFT_COLLECTIONS.events).doc(eventId).collection(GIFT_COLLECTIONS.gifts).doc(giftId).get();
	if (!doc.exists) return null;
	const data = doc.data();
	return data ? fromGiftDoc(doc.id, data) : null;
}

/**
 * Lista pública: 1 consulta (publicationStatus == 'published', ordenada).
 * Filtro de categoria é feito em memória — catálogos são pequenos; evita
 * um índice composto extra (decisão documentada no doc arquitetural).
 */
export async function listPublishedGifts(eventId: string, categoryId?: string): Promise<Gift[]> {
	const { adminDb } = await import('@/lib/firebase/admin');
	const snap = await adminDb
		.collection(GIFT_COLLECTIONS.events)
		.doc(eventId)
		.collection(GIFT_COLLECTIONS.gifts)
		.where('publicationStatus', '==', 'published')
		.orderBy('sortOrder', 'asc')
		.get();
	const gifts = snap.docs.map((d) => fromGiftDoc(d.id, d.data() as Record<string, unknown>));
	return categoryId ? gifts.filter((g) => g.categoryId === categoryId) : gifts;
}

/** Lista administrativa: inclui rascunhos e arquivados. */
export async function listGiftsAdmin(eventId: string): Promise<Gift[]> {
	const { adminDb } = await import('@/lib/firebase/admin');
	const snap = await adminDb.collection(GIFT_COLLECTIONS.events).doc(eventId).collection(GIFT_COLLECTIONS.gifts).get();
	return snap.docs.map((d) => fromGiftDoc(d.id, d.data() as Record<string, unknown>));
}

// =========
// MUTAÇÕES NÃO TRANSACIONAIS (não alteram disponibilidade de terceiros)
// =========

export interface CatalogWriteResult {
	success: boolean;
	giftId?: string;
	error?: string;
}

/**
 * Cria presente como rascunho ou publicado (validado pela máquina de
 * estados). desiredQuantity inicial não tem compromissos anteriores.
 */
export async function createGift(
	eventId: string,
	data: {
		title: string;
		description?: string;
		productUrl: string;
		imageUrl?: string;
		additionalImages?: string[];
		storeName: string;
		storeDomain: string;
		categoryId: string;
		estimatedPriceInCents?: number;
		currency?: string;
		desiredQuantity: number;
		featured: boolean;
		sortOrder: number;
		publish: boolean;
	},
	actorUid: string,
): Promise<CatalogWriteResult> {
	try {
		const { Timestamp } = await import('firebase-admin/firestore');
		const col = await giftCol(eventId);
		const ref = col.doc();

		const doc: Record<string, unknown> = {
			eventId,
			title: data.title,
			productUrl: data.productUrl,
			storeName: data.storeName,
			storeDomain: data.storeDomain,
			categoryId: data.categoryId,
			desiredQuantity: data.desiredQuantity,
			publicationStatus: data.publish ? 'published' : 'draft',
			featured: data.featured,
			sortOrder: data.sortOrder,
			version: 0,
			createdAt: Timestamp.now(),
			updatedAt: Timestamp.now(),
			createdBy: actorUid,
			updatedBy: actorUid,
		};
		if (data.description) doc.description = data.description;
		if (data.imageUrl) doc.imageUrl = data.imageUrl;
		if (data.additionalImages?.length) doc.additionalImages = data.additionalImages;
		// Preço desconhecido = campo AUSENTE (nunca 0).
		if (data.estimatedPriceInCents !== undefined) doc.estimatedPriceInCents = data.estimatedPriceInCents;
		if (data.currency) doc.currency = data.currency;

		await ref.set(doc);
		return { success: true, giftId: ref.id };
	} catch (e) {
		const message = e instanceof Error ? e.message : 'Erro desconhecido';
		console.error('[GiftCatalogRepository] createGift:', message);
		return { success: false, error: message };
	}
}

/** Campos que NÃO podem ser alterados por esta via (exigem transação ou são internos). */
const FORBIDDEN_FIELDS = new Set([
	'desiredQuantity', 'eventId', 'version', 'createdAt', 'createdBy',
	'publishedAt', 'publishedBy', 'id',
]);

/**
 * Edita campos não-quantidade de um presente. desiredQuantity e campos
 * internos são rejeitados aqui (mass assignment); a quantidade segue o
 * serviço transacional do bloco 04.4.
 */
export async function updateGiftBasic(
	eventId: string,
	giftId: string,
	patch: Record<string, unknown>,
	actorUid: string,
): Promise<CatalogWriteResult> {
	try {
		const forbidden = Object.keys(patch).filter((k) => FORBIDDEN_FIELDS.has(k));
		if (forbidden.length > 0) {
			return { success: false, error: `Campos não editáveis por esta via: ${forbidden.join(', ')}` };
		}
		const { FieldValue } = await import('firebase-admin/firestore');
		const ref = (await giftCol(eventId)).doc(giftId);
		const doc = await ref.get();
		if (!doc.exists) return { success: false, error: 'Presente não encontrado.' };

		const clean: Record<string, unknown> = { ...patch, updatedAt: FieldValue.serverTimestamp(), updatedBy: actorUid };
		await ref.update(clean);
		await writeGiftAudit(eventId, {
			action: 'gift.updated',
			actorId: actorUid,
			targetId: giftId,
			targetType: 'gift',
			operationId: `basic-update:${giftId}:${Date.now()}`,
			metadata: { fields: Object.keys(patch) },
		});
		return { success: true, giftId };
	} catch (e) {
		const message = e instanceof Error ? e.message : 'Erro desconhecido';
		console.error('[GiftCatalogRepository] updateGiftBasic:', message);
		return { success: false, error: message };
	}
}

/**
 * Publica / arquiva / restaura. Transições validadas pela máquina de
 * estados; 'restore' exige justificativa (rastreabilidade). Toda mudança
 * de publicação é auditada.
 */
export async function setGiftPublication(
	eventId: string,
	giftId: string,
	target: GiftPublicationStatus,
	actorUid: string,
	justification?: string,
): Promise<CatalogWriteResult> {
	try {
		const current = await getGift(eventId, giftId);
		if (!current) return { success: false, error: 'Presente não encontrado.' };
		if (target === 'published' && current.publicationStatus === 'archived' && !justification) {
			return { success: false, error: 'Restaurar um presente arquivado exige justificativa.' };
		}
		assertGiftPublicationTransition(current.publicationStatus, target);

		const { FieldValue } = await import('firebase-admin/firestore');
		const ref = (await giftCol(eventId)).doc(giftId);
		const patch: Record<string, unknown> = {
			publicationStatus: target,
			updatedAt: FieldValue.serverTimestamp(),
			updatedBy: actorUid,
		};
		if (target === 'archived') patch.archivedAt = FieldValue.serverTimestamp();
		if (target === 'published') patch.archivedAt = null;
		await ref.update(patch);
		await writeGiftAudit(eventId, {
			action: `gift.${target === 'published' ? (current.publicationStatus === 'archived' ? 'restored' : 'published') : 'archived'}`,
			actorId: actorUid,
			targetId: giftId,
			targetType: 'gift',
			operationId: `publication:${giftId}:${target}:${Date.now()}`,
			metadata: { from: current.publicationStatus, to: target },
			justification,
		});
		return { success: true, giftId };
	} catch (e) {
		const message = e instanceof Error ? e.message : 'Erro desconhecido';
		console.error('[GiftCatalogRepository] setGiftPublication:', message);
		return { success: false, error: message };
	}
}