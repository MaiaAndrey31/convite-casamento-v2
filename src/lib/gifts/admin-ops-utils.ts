/**
 * Utilitários puros das telas administrativas de reservas/compras (06.5)
 *
 * Ações permitidas derivam da MESMA máquina de estados do domínio
 * (state-machine.ts) — nenhuma tabela paralela de transições: a função
 * lista apenas as transições que o domínio aceita e que a operação
 * administrativa suporta (adminSetPurchaseStatus: acknowledged |
 * received | cancelled).
 */

import { assertPurchaseTransition } from './state-machine';
import type { GiftPurchase, GiftReservationStatus } from './types';

export type AdminPurchaseAction = 'acknowledged' | 'received' | 'cancelled';

export const ADMIN_PURCHASE_ACTIONS: AdminPurchaseAction[] = ['acknowledged', 'received', 'cancelled'];

/** Ações administrativas válidas para o estado atual de uma compra. */
export function purchaseAllowedActions(status: GiftPurchase['status']): AdminPurchaseAction[] {
	return ADMIN_PURCHASE_ACTIONS.filter((target) => {
		try {
			assertPurchaseTransition(status, target);
			return true;
		} catch {
			return false;
		}
	});
}

/** Declarações que merecem a tela de Revisões. */
export function needsAdminReview(purchase: GiftPurchase): boolean {
	return purchase.status === 'pending_review' || purchase.productMatchStatus === 'needs_review' || purchase.productMatchStatus === 'mismatch';
}

export const RESERVATION_STATUS_LABELS: Record<GiftReservationStatus, string> = {
	active: 'Ativa',
	expired: 'Expirada',
	cancelled: 'Cancelada',
	converted: 'Convertida em compra',
};

export const PURCHASE_STATUS_LABELS: Record<GiftPurchase['status'], string> = {
	reported: 'Informada',
	acknowledged: 'Reconhecida',
	received: 'Recebida',
	cancelled: 'Cancelada',
	pending_review: 'Pendentes de revisão',
};

export const PURCHASE_ACTION_LABELS: Record<AdminPurchaseAction, string> = {
	acknowledged: 'Reconhecer',
	received: 'Marcar como recebida',
	cancelled: 'Cancelar',
};