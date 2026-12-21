/**
 * Máquina de Estados — Lista de Presentes (bloco 04.3, doc aprovado §6)
 *
 * Todas as transições permitidas e proibidas. Estados terminais nunca são
 * reabertos implicitamente; correções administrativas passam por
 * transições explícitas (ex.: archived → published), com auditoria.
 *
 *   Publicação:  draft → published ⇄ archived  (archived → published = "restaurar")
 *   Reserva:      active → cancelled | active → converted
 *                active(+expirada) → expired   [somente reconciliação explícita]
 *                expired/cancelled/converted são terminais
 *   Compra:       reported → acknowledged → received
 *                reported | acknowledged → cancelled
 *                pending_review → reported | acknowledged | cancelled (admin)
 *                received/cancelled são terminais
 */

import { GiftDomainErrorCodes, giftError } from './errors';
import type { GiftPublicationStatus, GiftPurchaseStatus, GiftReservationStatus } from './types';

const GIFT_PUBLICATION_TRANSITIONS: Record<GiftPublicationStatus, GiftPublicationStatus[]> = {
	draft: ['published'],
	published: ['archived', 'draft'],
	archived: ['published'],
};

const RESERVATION_TRANSITIONS: Record<GiftReservationStatus, GiftReservationStatus[]> = {
	active: ['cancelled', 'converted', 'expired'],
	expired: [],
	cancelled: [],
	converted: [],
};

const PURCHASE_TRANSITIONS: Record<GiftPurchaseStatus, GiftPurchaseStatus[]> = {
	reported: ['acknowledged', 'cancelled'],
	acknowledged: ['received', 'cancelled'],
	received: [],
	cancelled: [],
};

function assertTransition<T extends string>(
	current: T,
	target: T,
	allowed: Record<T, T[]>,
	label: string,
): void {
	const next = allowed[current];
	if (!next || !next.includes(target)) {
		giftError(
			GiftDomainErrorCodes.INVALID_TRANSITION,
			`Transição inválida em ${label}: ${current} → ${target}.`,
			{ current, target },
		);
	}
}

export function assertGiftPublicationTransition(current: GiftPublicationStatus, target: GiftPublicationStatus): void {
	assertTransition(current, target, GIFT_PUBLICATION_TRANSITIONS, 'publicationStatus');
}

/** 'expired' só pode ser gravado por reconciliação explícita (nunca por leitura). */
export function assertReservationTransition(
	current: GiftReservationStatus,
	target: GiftReservationStatus,
	context: 'transaction' | 'reconciliation',
): void {
	if (target === 'expired' && context !== 'reconciliation') {
		giftError(
			GiftDomainErrorCodes.INVALID_TRANSITION,
			"Estado 'expired' exige reconciliação explícita; leituras e transações comuns não gravam expiração.",
		);
	}
	assertTransition(current, target, RESERVATION_TRANSITIONS, 'GiftReservation.status');
}

/**
 * Transição de compra. O estado adicional 'pending_review'
 * (declaração em conflito pós-expiração) transita apenas para estados
 * administrativos explícitos.
 */
export function assertPurchaseTransition(current: GiftPurchaseStatus | 'pending_review', target: GiftPurchaseStatus): void {
	if (current === 'pending_review') {
		if (target === 'received') {
			giftError(
				GiftDomainErrorCodes.INVALID_TRANSITION,
				"Declaração pendente de revisão não pode ir diretamente para 'received'.",
			);
		}
		return;
	}
	assertTransition(current, target, PURCHASE_TRANSITIONS, 'GiftPurchase.status');
}

export function isTerminalReservationStatus(status: GiftReservationStatus): boolean {
	return status === 'expired' || status === 'cancelled' || status === 'converted';
}

export function isTerminalPurchaseStatus(status: GiftPurchaseStatus | 'pending_review'): boolean {
	return status === 'received' || status === 'cancelled';
}