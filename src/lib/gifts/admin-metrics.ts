/**
 * Indicadores do Painel Administrativo (ETAPA 06.2)
 *
 * Módulo PURO (sem I/O): recebe presentes, reservas e compras do evento e
 * produz linhas por presente + agregados para o dashboard. O cálculo de
 * disponibilidade NÃO é duplicado — usa `computeAvailability` (fonte única).
 *
 * Escopo documentado (§7 do briefing):
 * - Totais de UNIDADES consideram presentes NÃO arquivados (rascunho +
 *   publicados); arquivados continuam contados em "arquivados".
 * - Estimativas financeiras consideram somente PUBLICADOS, moeda BRL
 *   (campo ausente = BRL). Preço desconhecido NÃO é somado como zero:
 *   aparece como contagem separada de "sem preço informado".
 * - Compras informadas ≠ reservas; recebidas são subconjunto das informadas
 *   (não somadas de novo). Progresso de compras = unidades informadas / desejadas.
 */

import { computeAvailability, isReservationValid, VALID_PURCHASE_STATUSES } from './availability';
import type { AvailabilityResult } from './availability';
import type { Gift, GiftPurchase, GiftReservation } from './types';

export interface GiftAdminRow {
	gift: Gift;
	desired: number;
	/** Unidades em reservas ativas não expiradas. */
	reserved: number;
	/** Unidades em compras válidas (reported/acknowledged/received). */
	purchased: number;
	/** Subconjunto de `purchased` — recebidas. */
	received: number;
	/** Unidades em declarações pendentes de revisão (não contabilizadas). */
	pendingReview: number;
	availability: AvailabilityResult;
}

export interface GiftsFinanceEstimate {
	/** Estimativa em centavos (apenas BRL; NÃO é faturamento nem pagamento). */
	publishedTotalCents: number;
	/** Estimativa das unidades com compra informada válida. */
	purchasedTotalCents: number;
	/** Estimativa das unidades ainda disponíveis. */
	availableTotalCents: number;
	/** Presentes publicados sem preço informado (não somados). */
	withoutPrice: number;
	/** Presentes publicados em moeda ≠ BRL (não somados à estimativa). */
	otherCurrency: number;
}

export interface GiftsOverview {
	rows: GiftAdminRow[];
	metrics: {
		totalGifts: number;
		published: number;
		draft: number;
		archived: number;
		desiredUnits: number;
		availableUnits: number;
		reservedUnits: number;
		purchasedUnits: number;
		receivedUnits: number;
		pendingReviewUnits: number;
		/** Reservas ativas expirando em ≤ 60 minutos. */
		reservationsExpiringSoon: number;
		/** Progresso de compras 0–100 (%; reservas NÃO contam). */
		purchaseProgressPct: number;
	};
	finance: GiftsFinanceEstimate;
}

const EXPIRING_SOON_MS = 60 * 60 * 1000;

function isBrl(currency: string | undefined): boolean {
	return currency === undefined || currency === 'BRL';
}

export function buildGiftsOverview(
	gifts: Gift[],
	reservations: GiftReservation[],
	purchases: GiftPurchase[],
	now: Date,
): GiftsOverview {
	const rows: GiftAdminRow[] = gifts.map((gift) => {
		const giftRes = reservations.filter((r) => r.giftId === gift.id);
		const giftPurchases = purchases.filter((p) => p.giftId === gift.id);
		const reserved = giftRes.filter((r) => r.status === 'active' && isReservationValid(r.expiresAt, now))
			.reduce((acc, r) => acc + r.quantity, 0);
		const valid = giftPurchases.filter((p) => (VALID_PURCHASE_STATUSES as readonly string[]).includes(p.status));
		const purchased = valid.reduce((acc, p) => acc + p.quantity, 0);
		const received = valid
			.filter((p) => p.status === 'received')
			.reduce((acc, p) => acc + p.quantity, 0);
		const pendingReview = giftPurchases
			.filter((p) => p.status === 'pending_review')
			.reduce((acc, p) => acc + p.quantity, 0);
		return {
			gift,
			desired: gift.desiredQuantity,
			reserved,
			purchased,
			received,
			pendingReview,
			availability: computeAvailability({
				desiredQuantity: gift.desiredQuantity,
				validPurchases: purchased,
				activeReservations: reserved,
				now,
			}),
		};
	});

	const active = rows.filter((r) => r.gift.publicationStatus !== 'archived');
	const published = rows.filter((r) => r.gift.publicationStatus === 'published');
	const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);

	const metrics = {
		totalGifts: rows.length,
		published: published.length,
		draft: rows.filter((r) => r.gift.publicationStatus === 'draft').length,
		archived: rows.filter((r) => r.gift.publicationStatus === 'archived').length,
		desiredUnits: sum(active.map((r) => r.desired)),
		availableUnits: sum(active.map((r) => r.availability.remaining)),
		reservedUnits: sum(active.map((r) => r.reserved)),
		purchasedUnits: sum(active.map((r) => r.purchased)),
		receivedUnits: sum(active.map((r) => r.received)),
		pendingReviewUnits: sum(rows.map((r) => r.pendingReview)),
		reservationsExpiringSoon: reservations.filter(
			(r) => r.status === 'active' && isReservationValid(r.expiresAt, now) && r.expiresAt.getTime() - now.getTime() <= EXPIRING_SOON_MS,
		).length,
		purchaseProgressPct: 0,
	};
	metrics.purchaseProgressPct =
		metrics.desiredUnits > 0 ? Math.round((metrics.purchasedUnits / metrics.desiredUnits) * 100) : 0;

	const priced = (r: GiftAdminRow) => r.gift.estimatedPriceInCents ?? 0;
	const finance: GiftsFinanceEstimate = {
		publishedTotalCents: sum(published.map((r) => (isBrl(r.gift.currency) ? priced(r) * r.desired : 0))),
		purchasedTotalCents: sum(published.map((r) => (isBrl(r.gift.currency) ? priced(r) * r.purchased : 0))),
		availableTotalCents: sum(published.map((r) => (isBrl(r.gift.currency) ? priced(r) * r.availability.remaining : 0))),
		withoutPrice: published.filter((r) => !isBrl(r.gift.currency) || r.gift.estimatedPriceInCents === undefined).length,
		otherCurrency: published.filter((r) => !isBrl(r.gift.currency)).length,
	};

	return { rows, metrics, finance };
}