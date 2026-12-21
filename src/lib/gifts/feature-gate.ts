/**
 * Feature gate — Lista de Presentes (bloco 04.3)
 *
 * Única porta de checagem "a funcionalidade está habilitada?". Toda
 * operação (reserva, compra, listagem administrativa) passa por aqui.
 * Desabilitado POR PADRÃO: evento sem bloco giftRegistry → FEATURE_DISABLED.
 */

import { getGiftRegistrySettings } from '@/lib/repositories/gift-settings.repository';
import { GiftDomainErrorCodes, giftError } from './errors';
import type { GiftRegistrySettings } from './settings';

export async function getGiftFeatureState(eventId: string): Promise<GiftRegistrySettings> {
	return getGiftRegistrySettings(eventId);
}

/**
 * Retorna as configurações ou lança FEATURE_DISABLED quando o módulo está
 * desligado. Use no início de toda operação de presentes.
 */
export async function requireGiftRegistryEnabled(eventId: string): Promise<GiftRegistrySettings> {
	const settings = await getGiftFeatureState(eventId);
	if (!settings.enabled) {
		giftError(
			GiftDomainErrorCodes.FEATURE_DISABLED,
			'A Lista de Presentes não está habilitada para este evento.',
		);
	}
	return settings;
}