/**
 * Validação pura de quantidade de presente (ETAPA 08.3)
 *
 * Rejeita valores não-inteiros, negativos, zero e acima da disponibilidade.
 * A validação final é sempre feita no servidor (transação); aqui é apenas
 * a regra de apresentação / pré-validação.
 */

export interface QuantityValidation {
	ok: boolean;
	quantity?: number;
	error?: string;
}

export function validateGuestQuantity(value: unknown, remaining: number): QuantityValidation {
	if (typeof value !== 'number' || !Number.isInteger(value)) {
		return { ok: false, error: 'Quantidade deve ser um número inteiro.' };
	}
	if (value <= 0) {
		return { ok: false, error: 'Quantidade deve ser maior que zero.' };
	}
	if (value > remaining) {
		return { ok: false, error: `Quantidade máxima disponível: ${remaining}.` };
	}
	return { ok: true, quantity: value };
}

export function getMaxSelectableQuantity(remaining: number): number {
	return Math.max(0, Math.floor(remaining));
}

export function shouldShowQuantitySelector(remaining: number): boolean {
	return remaining > 1;
}
