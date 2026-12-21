/**
 * Erros tipados do extrator de metadados — mesma convenção do módulo de
 * presentes (código estável em string; sem parsear mensagem).
 */

export const GiftMetadataErrorCodes = {
	INVALID_URL: 'INVALID_URL',
	UNSUPPORTED_PROTOCOL: 'UNSUPPORTED_PROTOCOL',
	CREDENTIALS_IN_URL: 'CREDENTIALS_IN_URL',
	PORT_NOT_ALLOWED: 'PORT_NOT_ALLOWED',
	BLOCKED_ADDRESS: 'BLOCKED_ADDRESS',
	DNS_RESOLUTION_FAILED: 'DNS_RESOLUTION_FAILED',
	DNS_ALL_ADDRESSES_BLOCKED: 'DNS_ALL_ADDRESSES_BLOCKED',
	REDIRECT_LIMIT_EXCEEDED: 'REDIRECT_LIMIT_EXCEEDED',
	TIMEOUT: 'TIMEOUT',
	RESPONSE_TOO_LARGE: 'RESPONSE_TOO_LARGE',
	INCOMPATIBLE_CONTENT_TYPE: 'INCOMPATIBLE_CONTENT_TYPE',
	TLS_ERROR: 'TLS_ERROR',
	NETWORK_ERROR: 'NETWORK_ERROR',
	CONCURRENCY_LIMIT: 'CONCURRENCY_LIMIT',
	PARSE_FAILED: 'PARSE_FAILED',
} as const;

export type GiftMetadataErrorCode =
	(typeof GiftMetadataErrorCodes)[keyof typeof GiftMetadataErrorCodes];

export class GiftMetadataError extends Error {
	readonly code: GiftMetadataErrorCode;
	readonly details?: Record<string, unknown>;

	constructor(code: GiftMetadataErrorCode, message: string, details?: Record<string, unknown>) {
		super(message);
		this.name = 'GiftMetadataError';
		this.code = code;
		this.details = details;
	}
}

/** Lança um erro de domínio do extrator. */
export function metadataError(code: GiftMetadataErrorCode, message: string, details?: Record<string, unknown>): never {
	throw new GiftMetadataError(code, message, details);
}
