/**
 * Schemas Zod — entradas do convidado (ETAPA 08.2)
 *
 * O cliente NUNCA envia eventId, invitationId, expiresAt, status final
 * ou contadores. A identidade é resolvida no servidor via token.
 */

import { z } from 'zod';
import { httpUrl, quantity } from './schemas';

export const guestReservationSchema = z.object({
	giftId: z.string().trim().min(1).max(64),
	quantity,
	idempotencyKey: z.string().trim().uuid('Chave de idempotência inválida'),
});

export const guestCancelReservationSchema = z.object({
	giftId: z.string().trim().min(1).max(64),
	idempotencyKey: z.string().trim().uuid('Chave de idempotência inválida'),
});

export const guestReportPurchaseSchema = z.object({
	giftId: z.string().trim().min(1).max(64),
	quantity,
	reportedProductUrl: httpUrl('Link do produto'),
	reservationId: z.string().trim().min(1).max(64).optional(),
	notes: z.string().trim().max(1000).optional(),
	idempotencyKey: z.string().trim().uuid('Chave de idempotência inválida'),
});

export const guestConvertReservationSchema = z.object({
	giftId: z.string().trim().min(1).max(64),
	reservationId: z.string().trim().min(1).max(64),
	reportedProductUrl: httpUrl('Link do produto').optional(),
	notes: z.string().trim().max(1000).optional(),
	idempotencyKey: z.string().trim().uuid('Chave de idempotência inválida'),
});

export const guestGiftStateSchema = z.object({
	giftId: z.string().trim().min(1).max(64),
});
