/**
 * DTO de Linha Administrativa (ETAPA 06.2)
 *
 * Converte GiftAdminRow + nome de categoria em um objeto SERIALIZÁVEL
 * (datas em ISO) para atravessar a fronteira Server → Client sem vazar
 * Timestamp/Date do Firestore. Regra geral do projeto: DTOs serializam
 * antes de chegar a Client Components.
 */

import type { GiftAdminRow } from './admin-metrics';

export interface GiftRowDTO {
	id: string;
	title: string;
	storeName: string;
	categoryName: string;
	imageUrl?: string;
	estimatedPriceInCents?: number;
	currency: string;
	desired: number;
	available: number;
	reserved: number;
	purchased: number;
	received: number;
	publicationStatus: string;
	derived: string;
	updatedAtISO: string;
	createdAtISO: string;
	featured: boolean;
	sortOrder: number;
}

export function toGiftRowDTO(row: GiftAdminRow, categoryName: string): GiftRowDTO {
	return {
		id: row.gift.id,
		title: row.gift.title,
		storeName: row.gift.storeName,
		categoryName,
		imageUrl: row.gift.imageUrl,
		estimatedPriceInCents: row.gift.estimatedPriceInCents,
		currency: row.gift.currency ?? 'BRL',
		desired: row.desired,
		available: row.availability.remaining,
		reserved: row.reserved,
		purchased: row.purchased,
		received: row.received,
		publicationStatus: row.gift.publicationStatus,
		derived: row.availability.derived,
		updatedAtISO: row.gift.updatedAt.toISOString(),
		createdAtISO: row.gift.createdAt.toISOString(),
		featured: row.gift.featured,
		sortOrder: row.gift.sortOrder,
	};
}

/** Formata centavos BRL; preço ausente devolve "—" (nunca "R$ 0,00"). */
export function formatBrl(cents: number | undefined): string {
	if (cents === undefined) return '—';
	return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100);
}