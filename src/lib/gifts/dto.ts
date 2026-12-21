/**
 * DTOs — Lista de Presentes (bloco 04.3, §16)
 *
 * DTOs públicos usam LISTA EXPLÍCITA de campos permitidos: nada de
 * spread do documento. Nunca expõem: tokens, invitationId (exceto o do
 * próprio convidado), nomes de compradores, URLs de terceiros, chaves de
 * idempotência, notes administrativas, campos de auditoria, version.
 */

import type { Gift, GiftDerivedAvailability, GiftPurchase, GiftReservation } from './types';

function iso(value: Date | { toDate(): Date } | string | undefined): string | undefined {
	if (value === undefined) return undefined;
	if (value instanceof Date) return value.toISOString();
	if (typeof value === 'string') return value;
	return value.toDate().toISOString();
}

// =========
// PÚBLICO
// =========

export interface GiftPublicDTO {
	id: string;
	title: string;
	description?: string;
	productUrl: string;
	imageUrl?: string;
	additionalImages: string[];
	storeName: string;
	categoryId: string;
	estimatedPriceInCents?: number;
	currency?: string;
	featured: boolean;
	sortOrder: number;
	desiredQuantity: number;
	derived: GiftDerivedAvailability;
}

export function toGiftPublicDTO(gift: Gift, derived: GiftDerivedAvailability): GiftPublicDTO {
	return {
		id: gift.id,
		title: gift.title,
		description: gift.description,
		productUrl: gift.productUrl,
		imageUrl: gift.imageUrl,
		additionalImages: gift.additionalImages,
		storeName: gift.storeName,
		categoryId: gift.categoryId,
		estimatedPriceInCents: gift.estimatedPriceInCents,
		currency: gift.currency,
		featured: gift.featured,
		sortOrder: gift.sortOrder,
		desiredQuantity: gift.desiredQuantity,
		derived,
	};
}

export interface MyReservationPublicDTO {
	giftId: string;
	quantity: number;
	status: GiftReservation['status'];
	expiresAt: string;
}

export function toMyReservationDTO(r: GiftReservation): MyReservationPublicDTO {
	return { giftId: r.giftId, quantity: r.quantity, status: r.status, expiresAt: iso(r.expiresAt) ?? '' };
}

// =========
// ADMINISTRATIVO (exige requireAdminSession; inclui dados de auditoria)
// =========

export type GiftAdminDTO = Gift;

export type GiftReservationAdminDTO = GiftReservation;

export interface GiftPurchaseAdminDTO {
	id: string;
	giftId: string;
	title?: string;
	invitationId?: string;
	reservationId?: string;
	quantity: number;
	reportedProductUrl: string;
	reportedCanonicalUrl?: string;
	productMatchStatus: GiftPurchase['productMatchStatus'];
	status: GiftPurchase['status'];
	notes?: string;
	source: GiftPurchase['source'];
	createdAt?: string;
	updatedAt?: string;
	acknowledgedAt?: string;
	receivedAt?: string;
	cancelledAt?: string;
}

export function toGiftPurchaseAdminDTO(p: GiftPurchase): GiftPurchaseAdminDTO {
	return {
		id: p.id,
		giftId: p.giftId,
		invitationId: p.invitationId,
		reservationId: p.reservationId,
		quantity: p.quantity,
		reportedProductUrl: p.reportedProductUrl,
		reportedCanonicalUrl: p.reportedCanonicalUrl,
		productMatchStatus: p.productMatchStatus,
		status: p.status,
		notes: p.notes,
		source: p.source,
		createdAt: iso(p.createdAt),
		updatedAt: iso(p.updatedAt),
		acknowledgedAt: iso(p.acknowledgedAt),
		receivedAt: iso(p.receivedAt),
		cancelledAt: iso(p.cancelledAt),
	};
}