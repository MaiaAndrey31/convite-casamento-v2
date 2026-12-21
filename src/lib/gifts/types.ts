/**
 * Tipos de Domínio — Lista de Presentes Inteligente (ETAPA 04, bloco 04.3)
 *
 * Fontes de verdade do módulo. Documentos Firestore são persistidos com
 * `Timestamp` (Admin SDK); os DTOs (`dto.ts`) convertem para string ISO
 * antes de atravessar a fronteira Server → Client.
 *
 * Regras:
 * - Preço em centavos, inteiro; desconhecido = campo AUSENTE (nunca 0).
 * - Disponibilidade é DERIVADA (availability.ts) — nunca persistida.
 * - Isolamento por evento: todo documento carrega `eventId`.
 */

/** Ciclo de publicação do presente (separado da disponibilidade). */
export type GiftPublicationStatus = 'draft' | 'published' | 'archived';

/** Estados de reserva. `expired` é gravado apenas por reconciliação. */
export type GiftReservationStatus = 'active' | 'expired' | 'cancelled' | 'converted';

/**
 * Estados de compra declarada. `acknowledged`/`received` são ações
 * administrativas — NUNCA significam verificação de pagamento.
 */
export type GiftPurchaseStatus = 'reported' | 'acknowledged' | 'received' | 'cancelled';

/** Status da declaração de compra pendente de revisão administrativa. */
export type GiftPendingStatus = 'pending_review';

/** Classificação de correspondência entre a URL informada e o produto. */
export type GiftProductMatchStatus =
	| 'unverified'
	| 'matched'
	| 'probable'
	| 'needs_review'
	| 'mismatch';

/** Origem do registro de compra. */
export type GiftPurchaseSource = 'guest' | 'admin';

/** Disponibilidade derivada (fonte única em availability.ts). */
export type GiftDerivedAvailability =
	| 'available'
	| 'partially_reserved'
	| 'partially_fulfilled'
	| 'fully_reserved'
	| 'fully_fulfilled';

export interface Gift {
	id: string;
	eventId: string;
	title: string;
	description?: string;
	/** URL da loja externa. Nunca tocada pela rede nesta etapa. */
	productUrl: string;
	canonicalUrl?: string;
	imageUrl?: string;
	additionalImages: string[];
	storeName: string;
	storeDomain: string;
	categoryId: string;
	/** Inteiro em centavos. Ausente = preço desconhecido (nunca 0). */
	estimatedPriceInCents?: number;
	currency?: string;
	desiredQuantity: number;
	publicationStatus: GiftPublicationStatus;
	featured: boolean;
	sortOrder: number;
	/** Campo de contenção transacional (decisão D1). */
	version: number;
	metadataSource?: string;
	metadataFetchedAt?: Date;
	/**
	 * Origem por campo de metadado (imported | admin), mantida pelo painel
	 * (ETAPA 06) para o merge seletivo da ETAPA 05. Ausente = tudo importado.
	 */
	metadataFieldOrigins?: Record<string, 'imported' | 'admin'>;
	createdAt: Date;
	updatedAt: Date;
	createdBy: string;
	updatedBy: string;
	archivedAt?: Date;
}

export interface GiftCategory {
	id: string;
	eventId: string;
	name: string;
	/** Único por evento. */
	slug: string;
	description?: string;
	icon?: string;
	sortOrder: number;
	active: boolean;
	createdAt: Date;
	updatedAt: Date;
}

export interface GiftReservation {
	id: string;
	eventId: string;
	giftId: string;
	/** Resolvido no servidor via token — nunca aceito do cliente. */
	invitationId: string;
	quantity: number;
	status: GiftReservationStatus;
	createdAt: Date;
	/** Timestamp do servidor: now + reservationDurationMinutes. */
	expiresAt: Date;
	updatedAt: Date;
	cancelledAt?: Date;
	convertedAt?: Date;
	idempotencyKey: string;
}

export interface GiftPurchase {
	id: string;
	eventId: string;
	giftId: string;
	reservationId?: string;
	invitationId?: string;
	quantity: number;
	/** Link que o convidado comprou de fato (pode ≠ produtoUrl). */
	reportedProductUrl: string;
	reportedCanonicalUrl?: string;
	productMatchStatus: GiftProductMatchStatus;
	/**
	 * `pending_review` = declaração registrada mas NÃO contabilizada na
	 * disponibilidade (conflito pós-expiração sem unidades livres).
	 */
	status: GiftPurchaseStatus | GiftPendingStatus;
	notes?: string;
	createdAt: Date;
	updatedAt: Date;
	acknowledgedAt?: Date;
	receivedAt?: Date;
	cancelledAt?: Date;
	idempotencyKey: string;
	source: GiftPurchaseSource;
}