/**
 * Schemas Zod — Lista de Presentes (bloco 04.3)
 *
 * Convenção do projeto: schemas compartilhados client+server (cf.
 * rsvp.schema.ts). ENTRADAS administrativas e públicas são schemas
 * DISTINTOS; nunca o schema integral do documento como entrada de update
 * (proteção contra mass assignment de campos internos: version, status,
 * contadores, campos de auditoria, eventId, timestamps).
 */

import { z } from 'zod';

// =========
// HELPERS
// =========

/** URL http(s) validada SEM tocar a rede (extração é ETAPA 05). */
export const httpUrl = (label: string) =>
	z
		.string()
		.trim()
		.url(`${label}: use uma URL completa (https://…)`)
		.refine((v) => /^https?:\/\//i.test(v), `${label}: apenas http/https`);

const priceCents = z
		.number()
		.int('Preço deve ser um inteiro de centavos (ex.: 12990 = R$ 129,90)')
		.min(1, 'Preço deve ser positivo; não informe preço desconhecido como 0')
		.max(100_000_000);

export const quantity = z.number().int().min(1).max(99);

// =========
// PRESENTES (admin)
// =========

export const giftCreateSchema = z.object({
	title: z.string().trim().min(1, 'Título é obrigatório').max(120),
	description: z.string().trim().max(2000).optional(),
	productUrl: httpUrl('URL do produto'),
	imageUrl: httpUrl('URL da imagem').optional(),
	additionalImages: z.array(z.string().url()).max(10).optional(),
	storeName: z.string().trim().min(1).max(120),
	categoryId: z.string().trim().min(1).max(64),
	/** Omitido ou null = preço desconhecido (nunca 0). */
	estimatedPriceInCents: priceCents.nullish(),
	currency: z.literal('BRL').default('BRL'),
	desiredQuantity: quantity.default(1),
	featured: z.boolean().default(false),
	sortOrder: z.number().int().min(0).max(9999).default(0),
});
export type GiftCreateData = z.infer<typeof giftCreateSchema>;

export const giftUpdateSchema = z
	.object({
		title: z.string().trim().min(1).max(120).optional(),
		description: z.string().trim().max(2000).nullable().optional(),
		productUrl: httpUrl('URL do produto').optional(),
		imageUrl: httpUrl('URL da imagem').nullable().optional(),
		additionalImages: z.array(z.string().url()).max(10).optional(),
		storeName: z.string().trim().min(1).max(120).optional(),
		categoryId: z.string().trim().min(1).max(64).optional(),
		estimatedPriceInCents: priceCents.nullable().optional(),
		currency: z.literal('BRL').optional(),
		/** Redução abaixo do comprometido é validada na transação (I3). */
		desiredQuantity: quantity.optional(),
		featured: z.boolean().optional(),
		sortOrder: z.number().int().min(0).max(9999).optional(),
	})
	.refine((o) => Object.keys(o).length > 0, { message: 'Informe ao menos um campo para alterar.' });
export type GiftUpdateData = z.infer<typeof giftUpdateSchema>;

/** Ação administrativa separada: publicação (transições validadas na máquina de estados). */
export const giftPublicationActionSchema = z.discriminatedUnion('action', [
	z.object({ action: z.literal('publish') }),
	z.object({ action: z.literal('archive') }),
	z.object({ action: z.literal('restore'), reason: z.string().trim().min(5).max(500) }),
]);
export type GiftPublicationActionData = z.infer<typeof giftPublicationActionSchema>;

// =========
// CATEGORIAS (admin — ETAPA 06.4)
// =========

export const categorySlug = z
	.string()
	.trim()
	.min(2, 'Identificador: mínimo de 2 caracteres')
	.max(64)
	.regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Identificador: apenas letras minúsculas, números e hífen (ex.: eletrodomesticos)');

/** Criação: todos os campos editáveis da categoria (sem eventId/createdAt). */
export const giftCategoryCreateSchema = z.object({
	name: z.string().trim().min(2, 'Nome: mínimo de 2 caracteres').max(80),
	slug: categorySlug,
	description: z.string().trim().max(300).optional(),
	icon: z.string().trim().max(64).optional(),
	sortOrder: z.number().int().min(0).max(999),
	active: z.boolean(),
});
export type GiftCategoryCreateData = z.infer<typeof giftCategoryCreateSchema>;

/** Atualização: patch parcial (repositório bloqueia campos internos). */
export const giftCategoryUpdateSchema = giftCategoryCreateSchema.partial();
export type GiftCategoryUpdateData = z.infer<typeof giftCategoryUpdateSchema>;