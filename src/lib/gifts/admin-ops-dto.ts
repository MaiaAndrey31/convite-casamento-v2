/**
 * DTO administrativo de compras (ETAPA 06.5)
 *
 * Conversão pura (testável): GiftPurchase → linha serializável para o
 * client, com títulos de presentes e nomes de convidados resolvidos em
 * memória (mapas prontos; nenhuma consulta extra).
 */

import type { Gift, GiftPurchase } from './types';

export interface PurchaseRow {
	id: string;
	giftId: string;
	giftTitle: string;
	guestName: string;
	quantity: number;
	reportedProductUrl: string;
	productMatchStatus: string;
	status: string;
	notes: string;
	createdAt: string;
	source: string;
}

interface GuestLike {
	invitationId?: string;
	fullName?: string;
}

export function toPurchaseRow(
	purchase: GiftPurchase,
	gifts: Gift[],
	guests: GuestLike[],
): PurchaseRow {
	const giftTitle = new Map(gifts.map((g) => [g.id, g.title]));
	const guestName = new Map(
		guests
			.filter((g): g is GuestLike & { invitationId: string } => typeof g.invitationId === 'string' && g.invitationId !== '')
			.map((g) => [g.invitationId, g.fullName ?? '']),
	);
	return {
		id: purchase.id,
		giftId: purchase.giftId,
		giftTitle: giftTitle.get(purchase.giftId) ?? purchase.giftId,
		guestName: guestName.get(purchase.invitationId ?? '') ?? '',
		quantity: purchase.quantity,
		reportedProductUrl: purchase.reportedProductUrl,
		productMatchStatus: purchase.productMatchStatus,
		status: purchase.status,
		notes: purchase.notes ?? '',
		createdAt: purchase.createdAt.toISOString(),
		source: purchase.source,
	};
}