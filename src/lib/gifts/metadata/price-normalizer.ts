/**
 * Normalizador de preços — §11 da ETAPA 05.
 *
 * Saída: inteiro em centavos + moeda. Regras:
 * - "R$ 1.299,90" → 129990 (BRL); "1299.90" estruturado → 129990;
 * - AMBÍGUO (parcelas, faixa, "a partir de") → undefined (campo ausente,
 *   nunca 0, nunca chute);
 * - moeda ≠ BRL → undefined (sem conversão cambial);
 * - fora do intervalo válido do domínio (1..100.000.000) → undefined.
 */

/** Marcadores de preço que NÃO é integral da variante (parcela/faixa/mínimo). */
const AMBIGUOUS_PATTERNS = [
	/parcel/i, /prestac/i, /juros/i, /a partir de/i, /até\s+r\$/i,
	/^\s*[-–~—]/, /\s[-–~—]\s*r\$/i, /\bde\s+r\$\s*[\d.,]+\s+ao\s+/i,
];

export interface ParsedPrice {
	inCents: number;
	currency: string;
}

/** decimal com no máximo 9 dígitos inteiros e 2 decimais. */
const DECIMAL_RE = /^\d{1,9}(\.\d{1,2})?$/;

/**
 * Decide qual separador é decimal pela POSIÇÃO (último Wins):
 * "1.299,90" → vírgula decimal BR; "1,299.90" → ponto decimal US;
 * separador único usa o tamanho do grupo (3 dígitos = milhar BR).
 */
function normalizeNumericText(text: string): number | undefined {
	const lastComma = text.lastIndexOf(',');
	const lastDot = text.lastIndexOf('.');

	if (lastComma >= 0 && lastDot >= 0) {
		const candidate = lastComma > lastDot
			? text.replace(/\./g, '').replace(',', '.')
			: text.replace(/,/g, '');
		return DECIMAL_RE.test(candidate) ? Number(candidate) : undefined;
	}

	if (lastComma >= 0) {
		const groups = text.split(',');
		const decimals = groups[groups.length - 1] ?? '';
		if (/^\d+$/.test(groups[0]!) && groups.every((g, i) => (i === 0 ? g.length > 0 && /^\d+$/.test(g) : g.length === 3))) {
			// "1,299" / "1,299,999" → milhar BR
			const int = groups.join('');
			return /^\d{1,9}$/.test(int) ? Number(int) : undefined;
		}
		if (decimals.length === 2 && /^\d{1,6}$/.test(groups[0]!)) {
			// "9,90" / "1299,90" → decimal BR
			const candidate = `${groups[0]}.${decimals}`;
			return Number(candidate);
		}
		return undefined;
	}

	if (lastDot >= 0) {
		const groups = text.split('.');
		if (groups.length >= 2 && /^\d{1,3}$/.test(groups[0]!) && groups.slice(1).every((g) => /^\d{3}$/.test(g))) {
			// "1.299" / "1.299.999" → milhar BR
			const int = groups.join('');
			return /^\d{1,9}$/.test(int) ? Number(int) : undefined;
		}
		// "1299.90" → decimal US; resto não bate → indefinido
		return DECIMAL_RE.test(text) && !text.startsWith('.') && !text.endsWith('.') ? Number(text) : undefined;
	}

	return /^\d{1,9}$/.test(text) ? Number(text) : undefined;
}

function toCentsFromNumber(value: number): number | undefined {
	if (!Number.isFinite(value) || value <= 0) return undefined;
	const cents = Math.round(value * 100);
	if (cents < 1 || cents > 100_000_000) return undefined;
	return cents;
}

/** Converte string de preço (formato BR ou US) em centavos; ambíguo → undefined. */
export function parsePriceString(raw: string, currency = 'BRL'): number | undefined {
	if (currency.toUpperCase() !== 'BRL') return undefined;
	const text = raw.trim();
	if (text === '') return undefined;
	if (AMBIGUOUS_PATTERNS.some((re) => re.test(text))) return undefined;

	// Remove símbolos/tokens de moeda e espaços internos.
	const cleaned = text
		.replace(/r\$/gi, '')
		.replace(/\bbrl\b/gi, '')
		.replace(/\$/g, '')
		.replace(/\s+/g, '');
	if (cleaned === '') return undefined;

	const value = normalizeNumericText(cleaned);
	if (value === undefined) return undefined;
	return toCentsFromNumber(value);
}

/**
 * Preço a partir de valor JSON (string ou number) com moeda explícita.
 * Números estruturados (JSON-LD) pulam o parsing textual.
 */
export function parseStructuredPrice(raw: string | number | undefined | null, currencyRaw?: string | null): ParsedPrice | undefined {
	if (raw === undefined || raw === null) return undefined;
	const currency = (currencyRaw ?? 'BRL').toUpperCase();
	if (typeof raw === 'number') {
		const cents = toCentsFromNumber(raw);
		if (cents === undefined) return undefined;
		return { inCents: cents, currency };
	}
	if (typeof raw !== 'string') return undefined;
	const cents = parsePriceString(raw, currency);
	if (cents === undefined) return undefined;
	return { inCents: cents, currency };
}
