/**
 * Erros de Domínio — Lista de Presentes (bloco 04.3)
 *
 * Convenção do projeto: erros transportam um código estável (strings como
 * TABLE_FULL nos repositórios existentes). Aqui, uma classe tipada para que
 * as ações e testes distinguam causas sem parsear mensagem.
 */

export const GiftDomainErrorCodes = {
	GIFT_NOT_FOUND: 'GIFT_NOT_FOUND',
	CATEGORY_NOT_FOUND: 'CATEGORY_NOT_FOUND',
	RESERVATION_NOT_FOUND: 'RESERVATION_NOT_FOUND',
	PURCHASE_NOT_FOUND: 'PURCHASE_NOT_FOUND',
	INVALID_TRANSITION: 'INVALID_TRANSITION',
	GIFT_NOT_PUBLISHED: 'GIFT_NOT_PUBLISHED',
	AVAILABILITY_EXHAUSTED: 'AVAILABILITY_EXHAUSTED',
	RESERVATION_EXPIRED: 'RESERVATION_EXPIRED',
	RESERVATION_CONFLICT: 'RESERVATION_CONFLICT',
	QUANTITY_BELOW_COMMITTED: 'QUANTITY_BELOW_COMMITTED',
	IDEMPOTENCY_CONFLICT: 'IDEMPOTENCY_CONFLICT',
	PURCHASE_REQUIRES_RESERVATION: 'PURCHASE_REQUIRES_RESERVATION',
	PERSISTENCE_INCONSISTENCY: 'PERSISTENCE_INCONSISTENCY',
	FEATURE_DISABLED: 'FEATURE_DISABLED',
	UNAUTHORIZED: 'UNAUTHORIZED',
	INVALID_INPUT: 'INVALID_INPUT',
} as const;

export type GiftDomainErrorCode =
	(typeof GiftDomainErrorCodes)[keyof typeof GiftDomainErrorCodes];

export class GiftDomainError extends Error {
	readonly code: GiftDomainErrorCode;
	readonly details?: Record<string, unknown>;

	constructor(code: GiftDomainErrorCode, message: string, details?: Record<string, unknown>) {
		super(message);
		this.name = 'GiftDomainError';
		this.code = code;
		this.details = details;
	}
}

/**
 * Lança um erro de domínio a partir de um código + mensagem.
 * Facilita a consistência dos pontos de lançamento.
 */
export function giftError(code: GiftDomainErrorCode, message: string, details?: Record<string, unknown>): never {
	throw new GiftDomainError(code, message, details);
}