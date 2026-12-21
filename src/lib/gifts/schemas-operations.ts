/**
 * Schemas Zod — parte 2: categorias, configurações, operações de
 * convidado e consultas (bloco 04.3).
 *
 * Regra de ouro (§15): entradas de convidado NUNCA incluem campos internos
 * (status administrativo, invitationId, expiresAt, quantity aceita do
 * cliente em admin, idempotencyKey gerada no servidor, eventId).
 */

import { z } from 'zod';
import { httpUrl, quantity } from './schemas';

// =========
// CATEGORIAS (admin)
// =========

export const categoryCreateSchema = z.object({
	name: z.string().trim().min(1, 'Nome é obrigatório').max(80),
	slug: z
		.string()
		.trim()
		.min(2)
		.max(80)
		.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use apenas minúsculas, números e hífens'),
	description: z.string().trim().max(500).optional(),
	icon: z.string().trim().max(100).optional(),
	sortOrder: z.number().int().min(0).max(9999).default(0),
	active: z.boolean().default(true),
});
export type CategoryCreateData = z.infer<typeof categoryCreateSchema>;

export const categoryUpdateSchema = z
	.object({
		name: z.string().trim().min(1).max(80).optional(),
		slug: categoryCreateSchema.shape.slug.optional(),
		description: z.string().trim().max(500).nullable().optional(),
		icon: z.string().trim().max(100).nullable().optional(),
		sortOrder: z.number().int().min(0).max(9999).optional(),
		active: z.boolean().optional(),
	})
	.refine((o) => Object.keys(o).length > 0, { message: 'Informe ao menos um campo para alterar.' });
export type CategoryUpdateData = z.infer<typeof categoryUpdateSchema>;

// =========
// CONFIGURAÇÕES giftRegistry (admin, bloco opcional do evento)
// =========

export const giftRegistrySettingsSchema = z.object({
	enabled: z.boolean().default(false),
	title: z.string().trim().max(200).default(''),
	description: z.string().trim().max(1000).default(''),
	reservationEnabled: z.boolean().default(true),
	reservationDurationMinutes: z.number().int().min(1).max(10080).default(1440),
	hideFullyPurchased: z.boolean().default(true),
	showEstimatedPrices: z.boolean().default(true),
	deliveryInstructions: z.string().trim().max(2000).default(''),
	allowPurchaseWithoutReservation: z.boolean().default(true),
});

// =========
// OPERAÇÕES DE CONVIDADO (servidor resolve identidade via token)
// =========

/** idempotencyKey: UUID gerado pelo formulário; escopo (evento, convidado, op). */
const idempotencyKey = z.string().trim().uuid('Chave de idempotência inválida');

export const createReservationInputSchema = z.object({
	giftId: z.string().trim().min(1).max(64),
	quantity: quantity,
	idempotencyKey,
});

/** Cancelamento: sem quantity (o servidor localiza pelo par convite+gift). */
export const cancelReservationInputSchema = z.object({
	giftId: z.string().trim().min(1).max(64),
	idempotencyKey,
});

/**
 * Compra direta informada. Com reservationId: fluxo "comprei após a
 * reserva expirar" (preserva o vínculo histórico). Sem: compra direta
 * (exige allowPurchaseWithoutReservation).
 */
export const reportPurchaseInputSchema = z.object({
	giftId: z.string().trim().min(1).max(64),
	quantity: quantity,
	reportedProductUrl: httpUrl('Link da compra'),
	reservationId: z.string().trim().min(1).max(64).optional(),
	notes: z.string().trim().max(1000).optional(),
	idempotencyKey,
});

/** Converte reserva ativa em compra declarada. */
export const convertReservationInputSchema = z.object({
	giftId: z.string().trim().min(1).max(64),
	reservationId: z.string().trim().min(1).max(64),
	reportedProductUrl: httpUrl('Link da compra').optional(),
	notes: z.string().trim().max(1000).optional(),
	idempotencyKey,
});

// =========
// OPERAÇÕES ADMINISTRATIVAS
// =========

export const adminPurchaseStatusInputSchema = z.object({
	purchaseId: z.string().trim().min(1).max(64),
	targetStatus: z.enum(['acknowledged', 'received', 'cancelled']),
	reason: z.string().trim().max(500).optional(),
});

/** Reconciliação explícita: grava status 'expired' nas reservas vencidas do gift. */
export const reconcileReservationsInputSchema = z.object({
	giftId: z.string().trim().min(1).max(64),
});

// =========
// CONSULTAS (filtros + paginação)
// =========

export const giftListQuerySchema = z.object({
	categoryId: z.string().trim().max(64).optional(),
	onlyAvailable: z.boolean().optional(),
	search: z.string().trim().max(80).optional(),
	page: z.number().int().min(1).max(1000).default(1),
	pageSize: z.number().int().min(1).max(60).default(24),
});
export type GiftListQueryData = z.infer<typeof giftListQuerySchema>;