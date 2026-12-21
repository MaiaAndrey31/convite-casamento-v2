/**
 * Configurações do evento — bloco `giftRegistry` (bloco 04.3, §5)
 *
 * Bloco OPCIONAL no documento events/{eventId}. Eventos existentes sem o
 * bloco continuam funcionando: defaults seguros, sem migração obrigatória.
 * Desabilitado POR PADRÃO — nunca habilitar automaticamente.
 */

import type { z } from 'zod';
import type { giftRegistrySettingsSchema } from './schemas-operations';

export type GiftRegistrySettings = z.infer<typeof giftRegistrySettingsSchema>;

export const GIFT_REGISTRY_DEFAULTS: GiftRegistrySettings = {
	enabled: false,
	title: '',
	description: '',
	reservationEnabled: true,
	reservationDurationMinutes: 1440,
	hideFullyPurchased: true,
	showEstimatedPrices: true,
	deliveryInstructions: '',
	allowPurchaseWithoutReservation: true,
};

/**
 * Mescla o bloco bruto (pode ser parcial ou ausente) com os defaults.
 * Valores inválidos de tipo caem no default (fail-safe, não fail-open:
 * `enabled` só é true se vier explicitamente true e válido).
 */
export function resolveGiftRegistrySettings(raw: unknown): GiftRegistrySettings {
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
		return { ...GIFT_REGISTRY_DEFAULTS };
	}
	const partial = raw as Partial<Record<keyof GiftRegistrySettings, unknown>>;
	const merged: GiftRegistrySettings = { ...GIFT_REGISTRY_DEFAULTS };

	if (typeof partial.enabled === 'boolean') merged.enabled = partial.enabled;
	if (typeof partial.title === 'string') merged.title = partial.title.slice(0, 200);
	if (typeof partial.description === 'string') merged.description = partial.description.slice(0, 1000);
	if (typeof partial.reservationEnabled === 'boolean') merged.reservationEnabled = partial.reservationEnabled;
	if (
		typeof partial.reservationDurationMinutes === 'number' &&
		Number.isInteger(partial.reservationDurationMinutes) &&
		partial.reservationDurationMinutes >= 1 &&
		partial.reservationDurationMinutes <= 10080
	) {
		merged.reservationDurationMinutes = partial.reservationDurationMinutes;
	}
	if (typeof partial.hideFullyPurchased === 'boolean') merged.hideFullyPurchased = partial.hideFullyPurchased;
	if (typeof partial.showEstimatedPrices === 'boolean') merged.showEstimatedPrices = partial.showEstimatedPrices;
	if (typeof partial.deliveryInstructions === 'string') merged.deliveryInstructions = partial.deliveryInstructions.slice(0, 2000);
	if (typeof partial.allowPurchaseWithoutReservation === 'boolean') merged.allowPurchaseWithoutReservation = partial.allowPurchaseWithoutReservation;

	return merged;
}