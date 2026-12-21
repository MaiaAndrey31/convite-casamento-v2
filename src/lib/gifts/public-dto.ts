/**
 * DTO público de presentes (ETAPA 07.2)
 *
 * Allowlist explícita: nada de spread do documento. Nunca expõe
 * `eventId`, `invitationId`, `version`, `createdBy`, `updatedBy`,
 * `metadataFieldOrigins`, `notes` ou campos administrativos.
 * URLs passam por sanitização; preço só aparece se `showPrices`.
 */

import { getSafeExternalUrl, getSafeImageUrl } from './public-url';
import type { AvailabilityResult } from './availability';
import type { Gift } from './types';

export interface PublicGiftDTO {
	id: string;
	title: string;
	description?: string;
	storeName: string;
	categoryId: string;
	categoryName?: string;
	/** URL externa sanitizada; ausente quando insegura. */
	productUrl?: string;
	imageUrl?: string;
	/** Preço formatado (pt-BR) ou null quando oculto/ausente. */
	priceLabel: string | null;
	/** Preço em centavos quando visível; ausente quando oculto. */
	estimatedPriceInCents?: number;
	featured: boolean;
	sortOrder: number;
	availability: AvailabilityResult;
}

export interface PublicGiftOptions {
	showPrices: boolean;
	categoryName?: string;
}

export function toPublicGiftDTO(
	gift: Gift,
	availability: AvailabilityResult,
	options: PublicGiftOptions,
): PublicGiftDTO {
	const productUrl = getSafeExternalUrl(gift.productUrl);
	const imageUrl = getSafeImageUrl(gift.imageUrl);
	const priceLabel = options.showPrices
		? (() => {
				try {
					return new Intl.NumberFormat('pt-BR', {
						style: 'currency',
						currency: gift.currency || 'BRL',
					}).format((gift.estimatedPriceInCents ?? 0) / 100);
				} catch {
					return null;
				}
		  })()
		: null;

	return {
		id: gift.id,
		title: gift.title,
		description: gift.description,
		storeName: gift.storeName,
		categoryId: gift.categoryId,
		categoryName: options.categoryName,
		productUrl: productUrl ?? undefined,
		imageUrl: imageUrl ?? undefined,
		priceLabel: options.showPrices && gift.estimatedPriceInCents !== undefined ? priceLabel : null,
		estimatedPriceInCents: options.showPrices ? gift.estimatedPriceInCents : undefined,
		featured: gift.featured,
		sortOrder: gift.sortOrder,
		availability,
	};
}
