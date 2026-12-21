/**
 * Catálogo público — montagem (ETAPA 07.3/07.4)
 *
 * Função PURA: recebe presentes publicados, reservas, compras e
 * configurações já resolvidas e devolve DTOs públicos prontos para
 * renderizar. Sem I/O, sem Firestore, sem fórmulas duplicadas:
 * disponibilidade vem de `computeAvailability` (fonte única).
 */

import { computeAvailability, isReservationValid, isValidPurchaseStatus } from './availability';
import { toPublicGiftDTO, type PublicGiftDTO } from './public-dto';
import { sortPublicGifts } from './public-catalog';
import type { Gift, GiftCategory, GiftPurchase, GiftReservation } from './types';
import type { GiftRegistrySettings } from './settings';

export interface PublicCatalogCategory {
	id: string;
	name: string;
	slug: string;
}

export interface PublicCatalogResult {
	enabled: boolean;
	title: string;
	description: string;
	deliveryInstructions: string;
	showPrices: boolean;
	categories: PublicCatalogCategory[];
	gifts: PublicGiftDTO[];
}

const EMPTY: PublicCatalogResult = {
	enabled: false,
	title: '',
	description: '',
	deliveryInstructions: '',
	showPrices: false,
	categories: [],
	gifts: [],
};

export function buildPublicCatalog(
	gifts: Gift[],
	reservations: GiftReservation[],
	purchases: GiftPurchase[],
	categories: GiftCategory[],
	settings: GiftRegistrySettings,
	now: Date = new Date(),
): PublicCatalogResult {
	if (!settings.enabled) return { ...EMPTY, enabled: false };

	const categoryName = new Map(
		categories.filter((c) => c.active).map((c) => [c.id, c.name]),
	);

	const visible = gifts.filter((g) => g.publicationStatus === 'published');

	const dtos: PublicGiftDTO[] = [];
	for (const gift of visible) {
		const reserved = reservations
			.filter((r) => r.giftId === gift.id && r.status === 'active' && isReservationValid(r.expiresAt, now))
			.reduce((acc, r) => acc + r.quantity, 0);
		const purchased = purchases
			.filter((p) => p.giftId === gift.id && isValidPurchaseStatus(p.status))
			.reduce((acc, p) => acc + p.quantity, 0);

		let availability;
		try {
			availability = computeAvailability({
				desiredQuantity: gift.desiredQuantity,
				validPurchases: purchased,
				activeReservations: reserved,
				now,
			});
		} catch {
			// Persistência inconsistente: nunca vazar erro para o convidado.
			continue;
		}

		if (settings.hideFullyPurchased && availability.remaining <= 0) continue;

		dtos.push(
			toPublicGiftDTO(gift, availability, {
				showPrices: settings.showEstimatedPrices,
				categoryName: categoryName.get(gift.categoryId),
			}),
		);
	}

	return {
		enabled: true,
		title: settings.title,
		description: settings.description,
		deliveryInstructions: settings.deliveryInstructions,
		showPrices: settings.showEstimatedPrices,
		categories: categories
			.filter((c) => c.active)
			.map((c) => ({ id: c.id, name: c.name, slug: c.slug })),
		gifts: sortPublicGifts(dtos, 'featured'),
	};
}
