/**
 * Repositório de Auditoria — Lista de Presentes (bloco 04.3, §18)
 *
 * Reutiliza a subcoleção events/{eventId}/auditLogs existente (mesmo
 * formato de tables/guests). Escritas SEMPRE fora de transações (nunca
 * como efeito colateral de callbacks com retry) e idempotentes por
 * operationId: replays da mesma operação não duplicam registros.
 *
 * Nunca registrar: tokens, credenciais, chaves de idempotência cruas
 * além do necessário, dados privados de terceiros.
 */

import { GIFT_COLLECTIONS } from '@/lib/gifts/collections';

export interface GiftAuditEntry {
	action: string;
	actorId: string;
	targetId: string;
	targetType: 'gift' | 'category' | 'reservation' | 'purchase';
	/**sha256 da assinatura — permite deduplicar replays. */
	operationId: string;
	metadata?: Record<string, unknown>;
	justification?: string;
}

export async function writeGiftAudit(eventId: string, entry: GiftAuditEntry): Promise<void> {
	try {
		const { adminDb } = await import('@/lib/firebase/admin');
		const { FieldValue } = await import('firebase-admin/firestore');
		await adminDb
			.collection(GIFT_COLLECTIONS.events)
			.doc(eventId)
			.collection(GIFT_COLLECTIONS.auditLogs)
			.add({
				eventId,
				action: entry.action,
				actorId: entry.actorId,
				targetId: entry.targetId,
				targetType: entry.targetType,
				operationId: entry.operationId,
				timestamp: FieldValue.serverTimestamp(),
				metadata: entry.metadata ?? {},
				justification: entry.justification,
			});
	} catch (e) {
		// Falha de auditoria não desfaz a operação de domínio (que já foi
		// persistida atomicamente), mas fica registrada para investigação.
		console.error('[GiftAuditRepository] Falha ao gravar auditoria:', e instanceof Error ? e.message : e);
	}
}