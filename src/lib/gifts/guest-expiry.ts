/**
 * Helpers puros de expiração de reserva (ETAPA 08.3)
 *
 * A fonte de verdade é o `expiresAt` persistido pelo servidor.
 * O relógio do navegador só formata a contagem regressiva exibida;
 * a validade é sempre reavaliada no servidor (computeAvailability).
 */

export function getRemainingMs(expiresAtIso: string, now: Date = new Date()): number {
	const expiresAt = new Date(expiresAtIso).getTime();
	if (Number.isNaN(expiresAt)) return 0;
	return Math.max(0, expiresAt - now.getTime());
}

export function isExpired(expiresAtIso: string, now: Date = new Date()): boolean {
	return getRemainingMs(expiresAtIso, now) <= 0;
}

export function formatRemainingMs(ms: number): string {
	if (!Number.isFinite(ms) || ms <= 0) return 'expirada';
	const totalSeconds = Math.floor(ms / 1000);
	const days = Math.floor(totalSeconds / 86400);
	const hours = Math.floor((totalSeconds % 86400) / 3600);
	const minutes = Math.floor((totalSeconds % 3600) / 60);
	const seconds = totalSeconds % 60;
	if (days > 0) return `${days}d ${hours}h ${minutes}m`;
	if (hours > 0) return `${hours}h ${minutes}m`;
	if (minutes > 0) return `${minutes}m ${seconds}s`;
	return `${seconds}s`;
}

export function formatExpiryDateTime(expiresAtIso: string): string {
	const date = new Date(expiresAtIso);
	if (Number.isNaN(date.getTime())) return '';
	return date.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}
