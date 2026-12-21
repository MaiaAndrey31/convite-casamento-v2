/**
 * Disponibilidade — FONTE ÚNICA de cálculo (bloco 04.3, decisão §7/§5 do doc).
 *
 * Module puro (sem I/O, sem Firestore): usado pelo painel admin, lista
 * pública, server actions e indicadores. Nenhum outro módulo recalcula.
 *
 *   disponibilidade = quantidadeDesejada − comprasValidas − reservasAtivas
 *
 * Compras válidas: reported | acknowledged | received
 * (pending_review NÃO contabiliza; cancelled não contabiliza)
 * Reservas ativas: status 'active' E expiresAt > agora
 *
 * Invariante I1: jamais negativo. Inconsistências de persistência NÃO são
 * mascaradas com Math.max(0, …): lançam PERSISTENCE_INCONSISTENCY.
 */

import { GiftDomainErrorCodes, giftError } from './errors';
import type { GiftDerivedAvailability, GiftPurchaseStatus } from './types';

export const VALID_PURCHASE_STATUSES: ReadonlyArray<GiftPurchaseStatus> = [
	'reported',
	'acknowledged',
	'received',
];

export function isValidPurchaseStatus(status: string): status is GiftPurchaseStatus {
	return (VALID_PURCHASE_STATUSES as readonly string[]).includes(status);
}

/**
 * Limite exato da expiração (doc de aprovação §11):
 *   expiresAt >  agora = válida;  expiresAt <= agora = expirada.
 */
export function isReservationValid(expiresAt: Date, now: Date): boolean {
	return expiresAt.getTime() > now.getTime();
}

export interface AvailabilityInput {
	desiredQuantity: number;
	/** Unidades em compras válidas (reported/acknowledged/received). */
	validPurchases: number;
	/** Unidades em reservas ativas não expiradas. */
	activeReservations: number;
	now: Date;
}

export interface AvailabilityResult {
	desired: number;
	committed: number;
	remaining: number;
	derived: GiftDerivedAvailability;
}

function assertNonNegativeInt(value: number, field: string): void {
	if (!Number.isInteger(value) || value < 0) {
		giftError(
			GiftDomainErrorCodes.PERSISTENCE_INCONSISTENCY,
			`Valor inválido (${field}): esperado inteiro ≥ 0, recebido ${value}.`,
			{ field, value },
		);
	}
}

/**
 * Calcula a disponibilidade derivada. Lança PERSISTENCE_INCONSISTENCY se os
 * entradas indicarem compromissos acima do desejado (nunca "clampa").
 */
export function computeAvailability(input: AvailabilityInput): AvailabilityResult {
	const { desiredQuantity, validPurchases, activeReservations } = input;
	assertNonNegativeInt(desiredQuantity, 'desiredQuantity');
	assertNonNegativeInt(validPurchases, 'validPurchases');
	assertNonNegativeInt(activeReservations, 'activeReservations');

	const committed = validPurchases + activeReservations;
	if (committed > desiredQuantity) {
		giftError(
			GiftDomainErrorCodes.PERSISTENCE_INCONSISTENCY,
			`Comprometido (${committed}) excede o desejado (${desiredQuantity}) — inconsistência de persistência.`,
			{ desiredQuantity, validPurchases, activeReservations },
		);
	}

	const remaining = desiredQuantity - committed;

	let derived: GiftDerivedAvailability;
	if (validPurchases >= desiredQuantity) derived = 'fully_fulfilled';
	else if (remaining === 0) derived = 'fully_reserved';
	else if (validPurchases > 0) derived = 'partially_fulfilled';
	else derived = activeReservations > 0 ? 'partially_reserved' : 'available';

	return { desired: desiredQuantity, committed, remaining, derived };
}

/**
 * Verificação usada ANTES de reduzir desiredQuantity (invariante I3):
 * nunca abaixo do total comprometido (compras válidas + reservas ativas).
 */
export function canReduceQuantity(
	desiredQuantity: number,
	newQuantity: number,
	validPurchases: number,
	activeReservations: number,
): boolean {
	return newQuantity >= validPurchases + activeReservations;
}