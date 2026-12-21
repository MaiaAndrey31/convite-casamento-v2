/**
 * Rate limiting proporcional ao porte (§8) — EM MEMÓRIA, por processo.
 *
 * Contadores por identidade (uid do admin / id do convidado) e por
 * domínio externo. IP NÃO é identidade (não é usado aqui).
 *
 * LIMITAÇÃO REAL: em serverless (Vercel) cada instância tem seus
 * próprios contadores — isto NÃO é proteção distribuída. Proposta para
 * publicação (NÃO implementada, exige autorização): persistir janela
 * em Firestore (`events/{id}/usageCounters`, merge + increment
 * transacional) — infraestrutura já existente, sem serviço novo.
 * Registrado como requisito de publicação no roadmap.
 */

export interface RateLimiterOptions {
	windowMs: number;
	maxPerWindow: number;
	now?: () => number;
}

interface Window {
	count: number;
	startedAt: number;
}

export interface RateLimiter {
	/** true = permitido (e conta); false = limite excedido. */	allow(key: string): boolean;
	reset(key: string): void;
	countFor(key: string): number;
}

export function createRateLimiter(opts: RateLimiterOptions): RateLimiter {
	const windowMs = opts.windowMs;
	const max = opts.maxPerWindow;
	const now = opts.now ?? Date.now;
	const windows = new Map<string, Window>();

	return {
		allow(key) {
			const t = now();
			let w = windows.get(key);
			if (!w || t - w.startedAt >= windowMs) {
				w = { count: 0, startedAt: t };
				windows.set(key, w);
			}
			if (w.count >= max) return false;
			w.count++;
			return true;
		},
		reset(key) {
			windows.delete(key);
		},
		countFor(key) {
			const w = windows.get(key);
			if (!w) return 0;
			if (now() - w.startedAt >= windowMs) return 0;
			return w.count;
		},
	};
}

/**
 * Limites adotados (justificativa no doc): admin = conveniência pontual
 * de cadastro; convidado (fluxo futuro) = declarações esporádicas;
 * domínio externo = gentileza com a loja (nunca scraping em massa).
 */
export function createServiceRateLimiters(now?: () => number) {
	return {
		admin: createRateLimiter({ windowMs: 60 * 60 * 1000, maxPerWindow: 30, now }),
		guest: createRateLimiter({ windowMs: 60 * 60 * 1000, maxPerWindow: 10, now }),
		byDomain: createRateLimiter({ windowMs: 60 * 60 * 1000, maxPerWindow: 10, now }),
	};
}

export type ServiceRateLimiters = ReturnType<typeof createServiceRateLimiters>;
