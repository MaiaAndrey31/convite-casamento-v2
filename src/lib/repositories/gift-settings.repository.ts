/**
 * Repositório de Configurações — bloco `giftRegistry` (bloco 04.3, §5)
 *
 * Lê o documento events/{eventId} (mecanismo existente de configurações) e
 * resolve o bloco opcional com defaults seguros. Eventos sem o bloco
 * funcionam normalmente (enabled=false; nada migra, nada habilita).
 *
 * Custo: 1 leitura de documento por chamada. Ações cacheiam em memória
 * por request quando necessário (ETAPA 06).
 */

import { GIFT_COLLECTIONS } from '@/lib/gifts/collections';
import { resolveGiftRegistrySettings, type GiftRegistrySettings } from '@/lib/gifts/settings';

export async function getGiftRegistrySettings(eventId: string): Promise<GiftRegistrySettings> {
	const { adminDb } = await import('@/lib/firebase/admin');
	const snapshot = await adminDb.collection(GIFT_COLLECTIONS.events).doc(eventId).get();

	if (!snapshot.exists) {
		return resolveGiftRegistrySettings(null);
	}

	const raw = snapshot.data()?.giftRegistry;
	return resolveGiftRegistrySettings(raw);
}