/**
 * Repositório de estado do convidado (ETAPA 08.2)
 *
 * Resolve o estado de UM presente para UM convidado autenticado por token.
 * Nunca confia em IDs do cliente: eventId e invitationId vêm do servidor.
 * Disponibilidade via `computeAvailability` (fonte única) através de
 * `buildMyGiftState` — sem fórmulas duplicadas.
 */

import { getGift } from './gift-catalog.repository';
import { getGiftRegistrySettings } from './gift-settings.repository';
import { buildMyGiftState, type MyGiftStateDTO } from '@/lib/gifts/guest-dto';
import { GIFT_COLLECTIONS } from '@/lib/gifts/collections';
import { fromReservationDoc, fromPurchaseDoc } from '@/lib/gifts/mappers';
import type { GiftPurchase, GiftReservation } from '@/lib/gifts/types';

export async function getMyGiftState(
	eventId: string,
	invitationId: string,
	giftId: string,
): Promise<MyGiftStateDTO | null> {
	const settings = await getGiftRegistrySettings(eventId);
	if (!settings.enabled) return null;

	const gift = await getGift(eventId, giftId);
	if (!gift || gift.publicationStatus !== 'published') return null;

	const { adminDb } = await import('@/lib/firebase/admin');
	const resCol = adminDb.collection(GIFT_COLLECTIONS.events).doc(eventId).collection(GIFT_COLLECTIONS.reservations);
	const buyCol = adminDb.collection(GIFT_COLLECTIONS.events).doc(eventId).collection(GIFT_COLLECTIONS.purchases);

	const [resSnap, buySnap] = await Promise.all([
		resCol.where('invitationId', '==', invitationId).where('giftId', '==', giftId).get(),
		buyCol.where('invitationId', '==', invitationId).where('giftId', '==', giftId).get(),
	]);

	const reservations: GiftReservation[] = resSnap.docs.map((d) =>
		fromReservationDoc(d.id, d.data() as Record<string, unknown>),
	);
	const purchases: GiftPurchase[] = buySnap.docs.map((d) =>
		fromPurchaseDoc(d.id, d.data() as Record<string, unknown>),
	);

	return buildMyGiftState(gift, reservations, purchases, settings, new Date());
}
