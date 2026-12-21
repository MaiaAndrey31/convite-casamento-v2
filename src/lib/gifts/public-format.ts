/**
 * Formatação pública de preços e disponibilidade (ETAPA 07.2)
 *
 * Regras de privacidade: preço ausente NUNCA vira zero; quando
 * `showEstimatedPrices` está desligado, nenhum preço é exibido nem usado
 * em filtros/ordenação. Rótulos em pt-BR, sem expor dados internos.
 */

import type { AvailabilityResult } from './availability';
import type { GiftDerivedAvailability } from './types';

export function formatPublicPrice(
	estimatedPriceInCents: number | undefined,
	showPrices: boolean,
	currency: string | undefined = 'BRL',
): string | null {
	if (!showPrices || estimatedPriceInCents === undefined) return null;
	try {
		return new Intl.NumberFormat('pt-BR', {
			style: 'currency',
			currency: currency || 'BRL',
		}).format(estimatedPriceInCents / 100);
	} catch {
		return null;
	}
}

export function getPublicAvailabilityLabel(derived: GiftDerivedAvailability): string {
	switch (derived) {
		case 'fully_fulfilled':
			return 'Presenteado';
		case 'fully_reserved':
			return 'Reservado';
		case 'partially_fulfilled':
			return 'Parcialmente presenteado';
		case 'partially_reserved':
			return 'Parcialmente reservado';
		default:
			return 'Disponível';
	}
}

export type PublicAvailabilityTone = 'available' | 'partial' | 'fulfilled' | 'reserved';

export function getPublicAvailabilityTone(derived: GiftDerivedAvailability): PublicAvailabilityTone {
	switch (derived) {
		case 'fully_fulfilled':
			return 'fulfilled';
		case 'fully_reserved':
			return 'reserved';
		case 'partially_fulfilled':
		case 'partially_reserved':
			return 'partial';
		default:
			return 'available';
	}
}

/** Texto curto para cards: "Disponível" / "1 de 3 presentes" etc. */
export function getPublicAvailabilitySummary(availability: AvailabilityResult): string {
	if (availability.remaining <= 0) {
		return getPublicAvailabilityLabel(availability.derived);
	}
	if (availability.committed > 0) {
		return `${availability.remaining} de ${availability.desired} ${availability.desired === 1 ? 'presente' : 'presentes'} disponíveis`;
	}
	return getPublicAvailabilityLabel(availability.derived);
}
