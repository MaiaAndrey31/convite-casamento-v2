/**
 * Detalhe público de um presente (ETAPA 07.5)
 *
 * Reutiliza as consultas por presente de gift-registry.repository
 * (1 leitura do presente + reservas ativas + compras válidas).
 * Retorna null quando desabilitado, inexistente ou não publicado.
 */

import { getGift } from './gift-catalog.repository';
import { getGiftAvailability } from './gift-registry.repository';
import { getGiftRegistrySettings } from './gift-settings.repository';
import { listCategories } from './gift-category.repository';
import { toPublicGiftDTO, type PublicGiftDTO } from '@/lib/gifts/public-dto';
import type { GiftRegistrySettings } from '@/lib/gifts/settings';

export interface PublicGiftDetail {
	settings: GiftRegistrySettings;
	gift: PublicGiftDTO;
	categoryName?: string;
}

export async function getPublicGiftDetail(eventId: string, giftId: string): Promise<PublicGiftDetail | null> {
	const settings = await getGiftRegistrySettings(eventId);
	if (!settings.enabled) return null;

	const gift = await getGift(eventId, giftId);
	if (!gift || gift.publicationStatus !== 'published') return null;

	const snapshot = await getGiftAvailability(eventId, giftId);
	if (snapshot.gift.id !== gift.id) return null;

	const categories = await listCategories(eventId, true);
	const category = categories.find((c) => c.id === gift.categoryId);

	return {
		settings,
		gift: toPublicGiftDTO(gift, snapshot.availability, {
			showPrices: settings.showEstimatedPrices,
			categoryName: category?.name,
		}),
		categoryName: category?.name,
	};
}
