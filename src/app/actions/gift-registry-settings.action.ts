'use server';

/**
 * Server Action — Salvar configurações giftRegistry (ETAPA 06.6)
 *
 * Grava o bloco INTEIRO events/{eventId}.giftRegistry (merge). O schema
 * compartilhado (giftRegistrySettingsSchema da ETAPA 04) garante os
 * mesmos limites do resolvedor (1–10080 minutos etc.). Auditoria registra
 * quem mudou o que (chaves alteradas).
 *
 * SEGURANÇA: requireAdminSession(); habilitar/desabilitar é decisão
 * explícita desta tela (nunca automática).
 */

import { requireAdminSession } from '@/lib/auth/admin-session';
import { getEventId } from '@/lib/firebase/event-id';
import { giftRegistrySettingsSchema } from '@/lib/gifts/schemas-operations';
import { GIFT_REGISTRY_DEFAULTS } from '@/lib/gifts/settings';
import { writeGiftAudit } from '@/lib/repositories/gift-audit.repository';
import { revalidatePath } from 'next/cache';
import type { ApiResponse } from '@/types';

export async function saveGiftRegistrySettingsAction(
	formData: Record<string, unknown>,
): Promise<ApiResponse<{ changed: string[] }>> {
	let uid: string;
	try {
		uid = (await requireAdminSession()).uid;
	} catch {
		return { success: false, error: 'Sessão administrativa inválida ou expirada. Faça login novamente.' };
	}

	const parsed = giftRegistrySettingsSchema.safeParse(formData);
	if (!parsed.success) {
		return {
			success: false,
			error: parsed.error.errors.map((e: { path: Array<string | number>; message: string }) => `${e.path.join('.') || 'configuração'}: ${e.message}`).join('; '),
		};
	}
	const settings = parsed.data;
	const eventId = getEventId();

	// Registra chaves alteradas em relação aos defaults (auditoria enxuta).
	const changed = (Object.keys(settings) as Array<keyof typeof settings>).filter(
		(k) => settings[k] !== GIFT_REGISTRY_DEFAULTS[k],
	);

	const { adminDb } = await import('@/lib/firebase/admin');
	await adminDb.collection('events').doc(eventId).set({ giftRegistry: settings }, { merge: true });

	await writeGiftAudit(eventId, {
		action: 'gift.settings.updated',
		actorId: uid,
		targetId: eventId,
		// O tipo de auditoria cobre entidades do módulo; configurações do
		// evento usam 'gift' como alvo raiz do bloco giftRegistry.
		targetType: 'gift',
		operationId: `gift-settings:${Date.now()}`,
		metadata: { enabled: settings.enabled, changed },
	});
	revalidatePath('/admin/presentes/configuracoes');
	revalidatePath('/admin/presentes');
	return { success: true, data: { changed: changed as string[] } };
}