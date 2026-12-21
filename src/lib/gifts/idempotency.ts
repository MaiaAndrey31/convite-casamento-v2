/**
 * Idempotência — determinismo e assinatura (bloco 04.3, §10 reforçado)
 *
 * ID do documento = sha256( eventId | ator | operação | parâmetros )
 *
 * A assinatura cobre TODOS os parâmetros que alteram o significado da
 * operação (presente, reserva, quantidade, URL informada…). Serialização
 * inequívoca: chaves ordenadas, JSON estrito de primitivos.
 *
 * Comportamento garantido pelos repositórios (transação):
 * - mesma chave + mesmos parâmetros → replay do resultado original;
 * - mesma chave + parâmetros diferentes → IDEMPOTENCY_CONFLICT;
 * - chave de outro convidado → impossível: o hash inclui o ator autenticado.
 */

/** Serialização canônica: objetos com chaves ordenadas, primitivos estritos. */
export function canonicalSerialize(params: Record<string, unknown>): string {
	function ser(value: unknown): string {
		if (value === null || typeof value === 'number' || typeof value === 'boolean' || typeof value === 'string') {
			return JSON.stringify(value);
		}
		if (value instanceof Date) {
			return JSON.stringify(value.toISOString());
		}
		if (Array.isArray(value)) {
			return `[${value.map(ser).join(',')}]`;
		}
		if (typeof value === 'object') {
			const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : 1));
			return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${ser(v)}`).join(',')}}`;
		}
		throw new TypeError(`Valor não serializável em assinatura de idempotência: ${typeof value}`);
	}
	return ser(params);
}

/**
 * Assinatura determinística dos parâmetros. Inclui eventId e ator
 * explicitamente para que a mesma chave nunca cruze eventos/convidados.
 */
export function buildIdempotencySignature(input: {
	eventId: string;
	actorId: string;
	operation: string;
	params: Record<string, unknown>;
}): string {
	const canonical = canonicalSerialize(input.params);
	return canonicalSerialize({
		eventId: input.eventId,
		actorId: input.actorId,
		operation: input.operation,
		params: canonical,
	});
}

/** ID determinístico do documento de operação (sha256 hexadecimal). */
export async function buildOperationDocumentId(signature: string): Promise<string> {
	const { createHash } = await import('node:crypto');
	return createHash('sha256').update(signature, 'utf8').digest('hex');
}