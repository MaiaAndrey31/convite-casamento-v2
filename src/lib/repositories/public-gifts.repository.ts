/**
 * Repositório do catálogo público (ETAPA 07.3)
 *
 * Uma leitura por coleção (presentes publicados, categorias ativas,
 * reservas, compras) e montagem pura em `buildPublicCatalog`.
 * Sem listeners, sem polling, sem mutação: leitura pública é
 * somente leitura. Falhas de Firestore caem em catálogo vazio
 * (a página decide o que mostrar) — nunca expõe erro interno.
 */

import { getGiftRegistrySettings } from './gift-settings.repository';
import { listPublishedGifts } from './gift-catalog.repository';
import { listCategories } from './gift-category.repository';
import { listEventReservations, listEventPurchases } from './gift-event.repository';
import { buildPublicCatalog, type PublicCatalogResult } from '@/lib/gifts/public-service';

export async function getPublicGiftCatalog(eventId: string): Promise<PublicCatalogResult> {
	try {
		const settings = await getGiftRegistrySettings(eventId);
		if (!settings.enabled) {
			return buildPublicCatalog([], [], [], [], settings);
		}
		const [gifts, categories, reservations, purchases] = await Promise.all([
			listPublishedGifts(eventId),
			listCategories(eventId, true),
			listEventReservations(eventId),
			listEventPurchases(eventId),
		]);
		return buildPublicCatalog(gifts, reservations, purchases, categories, settings);
	} catch {
		return buildPublicCatalog([], [], [], [], {
			enabled: false,
			title: '',
			description: '',
			reservationEnabled: true,
			reservationDurationMinutes: 1440,
			hideFullyPurchased: true,
			showEstimatedPrices: true,
			deliveryInstructions: '',
			allowPurchaseWithoutReservation: true,
		});
	}
}
