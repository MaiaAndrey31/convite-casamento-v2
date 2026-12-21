/**
 * Helpers de integração — Lista de Presentes (ETAPA 04, bloco 04.5)
 *
 * Cria dados FICTÍCIOS e ISOLADOS por execução (ids com sufixo de run)
 * diretamente no emulador via Admin SDK. NÃO usa mocks: todas as
 * operações testadas são as reais, com transações reais do Firestore.
 */

import { GIFT_COLLECTIONS } from '@/lib/gifts/collections';
import type { GuestContext } from './reservations';

export const RUN_ID = `run-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;

export interface TestEventOptions {
	enabled?: boolean;
	reservationDurationMinutes?: number;
	allowPurchaseWithoutReservation?: boolean;
	withSettingsBlock?: boolean;
}

async function db() {
	const { adminDb } = await import('@/lib/firebase/admin');
	return adminDb;
}

function eventDoc(eventId: string) {
	return db().then((d) => d.collection(GIFT_COLLECTIONS.events).doc(eventId));
}

/** Cria um evento de teste com bloco giftRegistry (ou sem bloco). */
export async function makeTestEvent(opts: TestEventOptions = {}): Promise<string> {
	const {
		enabled = true,
		reservationDurationMinutes = 1440,
		allowPurchaseWithoutReservation = true,
		withSettingsBlock = true,
	} = opts;
	const eventId = `gift-it-${RUN_ID}-${Math.floor(Math.random() * 1e4)}`;
	const data: Record<string, unknown> = {
		eventId,
		status: 'published',
		coupleNames: 'Teste & Integração',
	};
	if (withSettingsBlock) {
		data.giftRegistry = {
			enabled,
			title: 'Lista de teste',
			description: '',
			reservationEnabled: true,
			reservationDurationMinutes,
			hideFullyPurchased: true,
			showEstimatedPrices: true,
			deliveryInstructions: '',
			allowPurchaseWithoutReservation,
		};
	}
	const { FieldValue } = await import('firebase-admin/firestore');
	await (await eventDoc(eventId)).set({ ...data, createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp() });
	return eventId;
}

export interface MakeGiftOptions {
	desiredQuantity?: number;
	published?: boolean;
	title?: string;
}

/** Cria um presente de teste já publicado (ou draft) e devolve o giftId. */
export async function makeTestGift(eventId: string, opts: MakeGiftOptions = {}): Promise<string> {
	const { desiredQuantity = 1, published = true, title = 'Presente de teste' } = opts;
	const { adminDb } = await import('@/lib/firebase/admin');
	const { Timestamp } = await import('firebase-admin/firestore');
	const ref = adminDb
		.collection(GIFT_COLLECTIONS.events)
		.doc(eventId)
		.collection(GIFT_COLLECTIONS.gifts)
		.doc();
	await ref.set({
		eventId,
		title,
		productUrl: 'https://loja-ficticia.example/produto/1',
		storeName: 'Loja Fictícia',
		storeDomain: 'loja-ficticia.example',
		categoryId: 'geral',
		desiredQuantity,
		publicationStatus: published ? 'published' : 'draft',
		featured: false,
		sortOrder: 0,
		version: 0,
		createdAt: Timestamp.now(),
		updatedAt: Timestamp.now(),
		createdBy: 'test-admin',
		updatedBy: 'test-admin',
	});
	return ref.id;
}

export function guestCtx(eventId: string, invitationId: string): GuestContext {
	return { eventId, invitationId };
}

/** uuid v4 simples para chaves de idempotência (schema exige UUID). */
export function uuid(): string {
	const c = globalThis.crypto;
	if (c && 'randomUUID' in c) return c.randomUUID();
	throw new Error('crypto.randomUUID indisponível');
}

export interface RawGift {
	desiredQuantity: number;
	version: number;
	publicationStatus: string;
}

export async function rawGift(eventId: string, giftId: string): Promise<RawGift> {
	const d = await db();
	const snap = await d.collection(GIFT_COLLECTIONS.events).doc(eventId).collection(GIFT_COLLECTIONS.gifts).doc(giftId).get();
	const data = snap.data() ?? {};
	return {
		desiredQuantity: data.desiredQuantity as number,
		version: data.version as number,
		publicationStatus: data.publicationStatus as string,
	};
}

export interface ReservationDoc {
	id: string;
	invitationId: string;
	quantity: number;
	status: string;
}

export async function listReservations(eventId: string, giftId: string): Promise<ReservationDoc[]> {
	const d = await db();
	const snap = await d
		.collection(GIFT_COLLECTIONS.events)
		.doc(eventId)
		.collection(GIFT_COLLECTIONS.reservations)
		.where('giftId', '==', giftId)
		.get();
	return snap.docs.map((doc) => {
		const data = doc.data();
		return { id: doc.id, invitationId: data.invitationId, quantity: data.quantity, status: data.status };
	});
}

export interface PurchaseDoc {
	id: string;
	status: string;
	quantity: number;
	reservationId?: string;
	invitationId?: string;
}

export async function listPurchases(eventId: string, giftId: string): Promise<PurchaseDoc[]> {
	const d = await db();
	const snap = await d
		.collection(GIFT_COLLECTIONS.events)
		.doc(eventId)
		.collection(GIFT_COLLECTIONS.purchases)
		.where('giftId', '==', giftId)
		.get();
	return snap.docs.map((doc) => {
		const data = doc.data();
		return { id: doc.id, status: data.status, quantity: data.quantity, reservationId: data.reservationId, invitationId: data.invitationId };
	});
}

/** Força expiração de uma reserva (simula passagem do tempo do servidor). */
export async function forceExpire(eventId: string, reservationId: string): Promise<void> {
	const { adminDb } = await import('@/lib/firebase/admin');
	const { Timestamp } = await import('firebase-admin/firestore');
	await adminDb
		.collection(GIFT_COLLECTIONS.events)
		.doc(eventId)
		.collection(GIFT_COLLECTIONS.reservations)
		.doc(reservationId)
		.update({ expiresAt: Timestamp.fromDate(new Date(Date.now() - 60_000)) });
}

export { GIFT_COLLECTIONS };