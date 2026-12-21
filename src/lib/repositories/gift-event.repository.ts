/**
 * Repositório de Consultas Administrativas em Escala de Evento (ETAPA 06)
 *
 * Telas administrativas (dashboard, reservas, compras, revisões) precisam
 * de VISÃO GERAL do evento. Em vez de N+1 (uma consulta por presente),
 * cada tela faz UMA leitura por coleção (reservas, compras) e agrega em
 * memória — catálogos de casamento são dezenas de presentes e centenas
 * de reservas no máximo. O cálculo de disponibilidade CONTINUA sendo a
 * fonte única (`computeAvailability`); aqui só buscamos os insumos.
 */

import { GIFT_COLLECTIONS } from '@/lib/gifts/collections';
import { fromReservationDoc, fromPurchaseDoc } from '@/lib/gifts/mappers';
import type { GiftReservation, GiftPurchase } from '@/lib/gifts/types';

async function eventSub(eventId: string, name: string) {
	const { adminDb } = await import('@/lib/firebase/admin');
	return adminDb.collection(GIFT_COLLECTIONS.events).doc(eventId).collection(name);
}

/** Todas as reservas do evento (sem orderBy — evita índice novo; estado
 *  efetivo é decidido pela lógica de domínio, não pelo campo persistido). */
export async function listEventReservations(eventId: string): Promise<GiftReservation[]> {
	const snap = await (await eventSub(eventId, GIFT_COLLECTIONS.reservations)).get();
	return snap.docs.map((d) => fromReservationDoc(d.id, d.data() as Record<string, unknown>));
}

/** Todas as compras declaradas do evento (inclui pending_review e cancelled). */
export async function listEventPurchases(eventId: string): Promise<GiftPurchase[]> {
	const snap = await (await eventSub(eventId, GIFT_COLLECTIONS.purchases)).get();
	return snap.docs.map((d) => fromPurchaseDoc(d.id, d.data() as Record<string, unknown>));
}