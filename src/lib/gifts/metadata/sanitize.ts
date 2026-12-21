/**
 * Sanitização de conteúdo extraído — §6 da ETAPA 05.
 *
 * TUDO que vem de página externa é não confiável:
 * - HTML bruto é REMOVIDO (nunca passa adiante, jamais em
 *   dangerouslySetInnerHTML);
 * - entidades decodificadas com segurança (uma única passada, sem
 *   re-render);
 * - espaços normalizados, comprimentos limitados;
 * - o resultado é texto simples pronto para exibição segura.
 */

/** Limites de comprimento por tipo de campo (defensivos). */
export const LENGTH_LIMITS = {
	title: 300,
	description: 2000,
	generic: 200,
	url: 2000,
} as const;

const ENTITIES: Record<string, string> = {
	amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
	hellip: '…', mdash: '—', ndash: '–', laquo: '«', raquo: '»',
	eacute: 'é', aacute: 'á', oacute: 'ó', uacute: 'ú',
	atilde: 'ã', atil: 'ã', otilde: 'õ', ccedil: 'ç', ccirc: 'ê',
	acirc: 'â', acir: 'â', ocir: 'ô', otil: 'õ', igr: 'í',
};

/** Decodifica entidades UMA única vez (sem re-render → sem bypass). */
export function decodeEntities(text: string): string {
	return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity: string) => {
		const lower = entity.toLowerCase();
		if (lower.startsWith('#x')) {
			const code = Number.parseInt(entity.slice(2), 16);
			return isSafeCodePoint(code) ? safeFromCodePoint(code) : match;
		}
		if (lower.startsWith('#')) {
			const code = Number.parseInt(entity.slice(1), 10);
			return isSafeCodePoint(code) ? safeFromCodePoint(code) : match;
		}
		const known = ENTITIES[lower];
		if (known !== undefined) return known;
		return match; // entidade desconhecida permanece literal (segura)
	});
}

function isSafeCodePoint(code: number): boolean {
	return Number.isFinite(code) && code >= 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff);
}

function safeFromCodePoint(code: number): string {
	try {
		return String.fromCodePoint(code);
	} catch {
		return '';
	}
}

/**
 * Remove blocos de script/style INTEIROS (conteúdo não sobrevive) e
 * depois qualquer tag restante; colapsa espaços.
 */
export function stripHtml(text: string): string {
	return text
		.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, ' ')
		.replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, ' ')
		.replace(/<[^>]*>/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}

/**
 * Sanitização completa de um campo de texto extraído:
 * entidades → sem tags → espaços → limite de comprimento.
 */
export function sanitizeText(raw: string, limit: number = LENGTH_LIMITS.generic): string {
	const decoded = decodeEntities(raw);
	const plain = stripHtml(decoded);
	return plain.length <= limit ? plain : plain.slice(0, limit).trimEnd();
}
