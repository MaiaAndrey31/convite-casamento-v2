/**
 * Constantes de persistência — Lista de Presentes (bloco 04.3)
 *
 * Subcoleções sob events/{eventId} (isolamento por evento; sem coleções
 * globais). Nomes idênticos aos definidos na proposta aprovada.
 */

export const GIFT_COLLECTIONS = {
	gifts: 'gifts',
	categories: 'giftCategories',
	reservations: 'giftReservations',
	purchases: 'giftPurchases',
	/** Reutilizada pelos demais módulos (mesma subcoleção do evento). */
	auditLogs: 'auditLogs',
	events: 'events',
} as const;

/** Limite padrão de paginação (consultas Firestore). */
export const GIFT_DEFAULT_PAGE_SIZE = 24;