/**
 * Mappers — documento Firestore bruto → tipos de domínio (bloco 04.3)
 *
 * Convertem Timestamp → Date (o DTO converte Date → ISO na fronteira).
 * Campos ausentes mantêm seus defaults de domínio.
 */

import type { Gift, GiftCategory, GiftPurchase, GiftReservation } from './types';

type Raw = Record<string, unknown>;

interface TimestampLike {
	toDate(): Date;
}

function asDate(value: unknown): Date | undefined {
	if (value instanceof Date) return value;
	if (value && typeof value === 'object' && typeof (value as TimestampLike).toDate === 'function') {
		return (value as TimestampLike).toDate();
	}
	return undefined;
}

function str(value: unknown, fallback = ''): string {
	return typeof value === 'string' ? value : fallback;
}

export function fromGiftDoc(id: string, data: Raw): Gift {
	return {
		id,
		eventId: str(data.eventId),
		title: str(data.title),
		description: typeof data.description === 'string' ? data.description : undefined,
		productUrl: str(data.productUrl),
		canonicalUrl: typeof data.canonicalUrl === 'string' ? data.canonicalUrl : undefined,
		imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : undefined,
		additionalImages: Array.isArray(data.additionalImages) ? (data.additionalImages as string[]) : [],
		storeName: str(data.storeName),
		storeDomain: str(data.storeDomain),
		categoryId: str(data.categoryId),
		estimatedPriceInCents: typeof data.estimatedPriceInCents === 'number' ? data.estimatedPriceInCents : undefined,
		currency: typeof data.currency === 'string' ? data.currency : undefined,
		desiredQuantity: typeof data.desiredQuantity === 'number' ? data.desiredQuantity : 1,
		publicationStatus: (data.publicationStatus as Gift['publicationStatus']) ?? 'draft',
		featured: data.featured === true,
		sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : 0,
		version: typeof data.version === 'number' ? data.version : 0,
		metadataSource: typeof data.metadataSource === 'string' ? data.metadataSource : undefined,
		metadataFetchedAt: asDate(data.metadataFetchedAt),
		metadataFieldOrigins:
			data.metadataFieldOrigins && typeof data.metadataFieldOrigins === 'object' && !Array.isArray(data.metadataFieldOrigins)
				? (data.metadataFieldOrigins as Record<string, 'imported' | 'admin'>)
				: undefined,
		createdAt: asDate(data.createdAt) ?? new Date(0),
		updatedAt: asDate(data.updatedAt) ?? new Date(0),
		createdBy: str(data.createdBy),
		updatedBy: str(data.updatedBy),
		archivedAt: asDate(data.archivedAt),
	};
}

export function fromCategoryDoc(id: string, data: Raw): GiftCategory {
	return {
		id,
		eventId: str(data.eventId),
		name: str(data.name),
		slug: str(data.slug),
		description: typeof data.description === 'string' ? data.description : undefined,
		icon: typeof data.icon === 'string' ? data.icon : undefined,
		sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : 0,
		active: data.active !== false,
		createdAt: asDate(data.createdAt) ?? new Date(0),
		updatedAt: asDate(data.updatedAt) ?? new Date(0),
	};
}

export function fromReservationDoc(id: string, data: Raw): GiftReservation {
	return {
		id,
		eventId: str(data.eventId),
		giftId: str(data.giftId),
		invitationId: str(data.invitationId),
		quantity: typeof data.quantity === 'number' ? data.quantity : 1,
		status: (data.status as GiftReservation['status']) ?? 'active',
		createdAt: asDate(data.createdAt) ?? new Date(0),
		expiresAt: asDate(data.expiresAt) ?? new Date(0),
		updatedAt: asDate(data.updatedAt) ?? new Date(0),
		cancelledAt: asDate(data.cancelledAt),
		convertedAt: asDate(data.convertedAt),
		idempotencyKey: str(data.idempotencyKey),
	};
}

export function fromPurchaseDoc(id: string, data: Raw): GiftPurchase {
	return {
		id,
		eventId: str(data.eventId),
		giftId: str(data.giftId),
		reservationId: typeof data.reservationId === 'string' ? data.reservationId : undefined,
		invitationId: typeof data.invitationId === 'string' ? data.invitationId : undefined,
		quantity: typeof data.quantity === 'number' ? data.quantity : 1,
		reportedProductUrl: str(data.reportedProductUrl),
		reportedCanonicalUrl: typeof data.reportedCanonicalUrl === 'string' ? data.reportedCanonicalUrl : undefined,
		productMatchStatus: (data.productMatchStatus as GiftPurchase['productMatchStatus']) ?? 'unverified',
		status: data.status as GiftPurchase['status'],
		notes: typeof data.notes === 'string' ? data.notes : undefined,
		createdAt: asDate(data.createdAt) ?? new Date(0),
		updatedAt: asDate(data.updatedAt) ?? new Date(0),
		acknowledgedAt: asDate(data.acknowledgedAt),
		receivedAt: asDate(data.receivedAt),
		cancelledAt: asDate(data.cancelledAt),
		idempotencyKey: str(data.idempotencyKey),
		source: (data.source as GiftPurchase['source']) ?? 'guest',
	};
}