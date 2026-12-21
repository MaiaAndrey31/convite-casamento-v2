/**
 * Resultado de operações — convenção ApiResponse do projeto
 * (success/error), com errorCode estável para diferenciar causas sem
 * parsear mensagem. Erros de domínio preservam code+details.
 */

import { GiftDomainError, type GiftDomainErrorCode } from '@/lib/gifts/errors';

export interface OpResult<T = unknown> {
	success: boolean;
	data?: T;
	error?: string;
	errorCode?: GiftDomainErrorCode;
}

export function mapOpError<T>(e: unknown): OpResult<T> {
	if (e instanceof GiftDomainError) {
		return { success: false, error: e.message, errorCode: e.code };
	}
	if (e instanceof Error && e.message === 'GIFT_NOT_FOUND') {
		return { success: false, error: 'Presente não encontrado.', errorCode: 'GIFT_NOT_FOUND' };
	}
	const message = e instanceof Error ? e.message : 'Erro desconhecido';
	console.error('[GiftOperations]', message);
	return { success: false, error: 'Não foi possível concluir a operação. Tente novamente.' };
}