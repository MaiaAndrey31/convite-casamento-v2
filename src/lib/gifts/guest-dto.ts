/**
 * DTOs públicos do convidado (ETAPA 08.2/08.3)
 *
 * Allowlist explícita: nada de spread do documento. Nunca expõe
 * eventId, invitationId, version, tokens ou campos administrativos.
 * `expiresAt` vem como ISO para o cliente exibir a contagem regressiva
 * sem depender do relógio do navegador como autoridade.
 */

import { computeAvailability, isReservationValid, isValidPurchaseStatus } from './availability';
import { getSafeExternalUrl } from './public-url';
import type { Gift, GiftPurchase, GiftReservation } from './types';
import type { GiftRegistrySettings } from './settings';

export interface MyReservationDTO {
	id: string;
	giftId: string;
	quantity: number;
	status: GiftReservation['status'];
	expiresAt: string;
	remainingMs: number;
	isActive: boolean;
}

export interface MyPurchaseDTO {
	id: string;
	giftId: string;
	quantity: number;
	status: GiftPurchase['status'] | 'pending_review';
	reportedProductUrl?: string;
	reportedCanonicalUrl?: string;
	productMatchStatus: GiftPurchase['productMatchStatus'];
	createdAt: string;
	updatedAt: string;
}

export interface MyGiftStateDTO {
	giftId: string;
	title: string;
	storeName: string;
	productUrl?: string;
	imageUrl?: string;
	availability: {
		desired: number;
		committed: number;
		remaining: number;
		derived: string;
	};
	reservations: MyReservationDTO[];
	purchases: MyPurchaseDTO[];
	canReserve: boolean;
	canReportPurchase: boolean;
	reservationDurationMinutes: number;
}

export function toMyReservationDTO(r: GiftReservation, now: Date): MyReservationDTO {
	const expiresAt = r.expiresAt instanceof Date ? r.expiresAt : new Date(r.expiresAt as unknown as string);
	const remainingMs = Math.max(0, expiresAt.getTime() - now.getTime());
	return {
		id: r.id,
		giftId: r.giftId,
		quantity: r.quantity,
		status: r.status,
		expiresAt: expiresAt.toISOString(),
		remainingMs,
		isActive: r.status === 'active' && isReservationValid(expiresAt, now),
	};
}

export function toMyPurchaseDTO(p: GiftPurchase): MyPurchaseDTO {
	return {
		id: p.id,
		giftId: p.giftId,
		quantity: p.quantity,
		status: p.status,
		reportedProductUrl: p.reportedProductUrl ? getSafeExternalUrl(p.reportedProductUrl) ?? undefined : undefined,
		reportedCanonicalUrl: p.reportedCanonicalUrl ? getSafeExternalUrl(p.reportedCanonicalUrl) ?? undefined : undefined,
		productMatchStatus: p.productMatchStatus,
		createdAt: p.createdAt instanceof Date ? p.createdAt.toISOString() : String(p.createdAt),
		updatedAt: p.updatedAt instanceof Date ? p.updatedAt.toISOString() : String(p.updatedAt),
	};
}

export function buildMyGiftState(
	gift: Gift,
	reservations: GiftReservation[],
	purchases: GiftPurchase[],
	settings: GiftRegistrySettings,
	now: Date = new Date(),
): MyGiftStateDTO {
	const activeReservations = reservations.filter((r) => r.status === 'active' && isReservationValid(r.expiresAt, now));
	const validPurchases = purchases.filter((p) => isValidPurchaseStatus(p.status));
	const availability = computeAvailability({
		desiredQuantity: gift.desiredQuantity,
		validPurchases: validPurchases.reduce((acc, p) => acc + p.quantity, 0),
		activeReservations: activeReservations.reduce((acc, r) => acc + r.quantity, 0),
		now,
	});

	const myReservations = reservations
		.map((r) => toMyReservationDTO(r, now))
		.sort((a, b) => b.expiresAt.localeCompare(a.expiresAt));

	const myPurchases = purchases
		.map((p) => toMyPurchaseDTO(p))
		.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

	const canReserve = settings.reservationEnabled && availability.remaining > 0;
	const canReportPurchase = settings.enabled && (settings.allowPurchaseWithoutReservation || myReservations.some((r) => r.status === 'active'));

	return {
		giftId: gift.id,
		title: gift.title,
		storeName: gift.storeName,
		productUrl: gift.productUrl ? getSafeExternalUrl(gift.productUrl) ?? undefined : undefined,
		imageUrl: gift.imageUrl ? getSafeExternalUrl(gift.imageUrl) ?? undefined : undefined,
		availability: {
			desired: availability.desired,
			committed: availability.committed,
			remaining: availability.remaining,
			derived: availability.derived,
		},
		reservations: myReservations,
		purchases: myPurchases,
		canReserve,
		canReportPurchase,
		reservationDurationMinutes: settings.reservationDurationMinutes,
	};
}
