/**
 * Testes — Schemas Zod (bloco 04.3/04.5)
 * Casos válidos, inválidos e limites + proteção contra mass assignment.
 */

import { describe, expect, it } from 'vitest';
import { giftCreateSchema, giftUpdateSchema, giftPublicationActionSchema } from './schemas';
import {
	categoryCreateSchema,
	createReservationInputSchema,
	reportPurchaseInputSchema,
	convertReservationInputSchema,
	adminPurchaseStatusInputSchema,
	giftListQuerySchema,
} from './schemas-operations';

const UUID = '3f2b8c1a-9d4e-4f6a-b7c8-1e2f3a4b5c6d';

describe('giftCreateSchema', () => {
	const ok = {
		title: 'Jogo de panelas',
		productUrl: 'https://loja.example/produto/123',
		storeName: 'Loja X',
		categoryId: 'cozinha',
	};
	it('aceita presente válido com defaults', () => {
		const r = giftCreateSchema.parse(ok);
		expect(r.desiredQuantity).toBe(1);
		expect(r.currency).toBe('BRL');
		expect(r.featured).toBe(false);
	});
	it('preço 0 é rejeitado (desconhecido ≠ zero)', () => {
		expect(giftCreateSchema.safeParse({ ...ok, estimatedPriceInCents: 0 }).success).toBe(false);
	});
	it('preço ausente é aceito (desconhecido)', () => {
		expect(giftCreateSchema.safeParse(ok).success).toBe(true);
	});
	it('preço não inteiro é rejeitado', () => {
		expect(giftCreateSchema.safeParse({ ...ok, estimatedPriceInCents: 10.5 }).success).toBe(false);
	});
	it('URL inválida ou não-http é rejeitada', () => {
		expect(giftCreateSchema.safeParse({ ...ok, productUrl: 'loja.example' }).success).toBe(false);
		expect(giftCreateSchema.safeParse({ ...ok, productUrl: 'ftp://loja.example/x' }).success).toBe(false);
	});
	it('quantidade fora de 1..99 é rejeitada', () => {
		expect(giftCreateSchema.safeParse({ ...ok, desiredQuantity: 0 }).success).toBe(false);
		expect(giftCreateSchema.safeParse({ ...ok, desiredQuantity: 100 }).success).toBe(false);
	});
	it('título vazio é rejeitado', () => {
		expect(giftCreateSchema.safeParse({ ...ok, title: '   ' }).success).toBe(false);
	});
});

describe('giftUpdateSchema (sem schema integral do documento)', () => {
	it('update vazio é rejeitado', () => {
		expect(giftUpdateSchema.safeParse({}).success).toBe(false);
	});
	it('campos internos não são aceitos (strip)', () => {
		const r = giftUpdateSchema.parse({ title: 'Novo', version: 99, eventId: 'e', createdAt: 'x' });
		expect(Object.keys(r)).toEqual(['title']);
	});
});

describe('giftPublicationActionSchema', () => {
	it('restore exige justificativa mínima', () => {
		expect(giftPublicationActionSchema.safeParse({ action: 'restore' }).success).toBe(false);
		expect(giftPublicationActionSchema.safeParse({ action: 'restore', reason: 'presente devolvido pelo convidado' }).success).toBe(true);
	});
});

describe('categoryCreateSchema', () => {
	it('slug válido e nome obrigatório', () => {
		expect(categoryCreateSchema.safeParse({ name: 'Cozinha', slug: 'cozinha' }).success).toBe(true);
		expect(categoryCreateSchema.safeParse({ name: 'Cozinha', slug: 'Cozinha!' }).success).toBe(false);
		expect(categoryCreateSchema.safeParse({ name: '', slug: 'x' }).success).toBe(false);
	});
});

describe('operações de convidado — strip de campos internos', () => {
	it('reserva: aceita giftId/quantity/key e descarta invitationId/eventId', () => {
		const r = createReservationInputSchema.parse({
			giftId: 'g1', quantity: 2, idempotencyKey: UUID, invitationId: 'invasivo', eventId: 'e',
		});
		expect(Object.keys(r).sort()).toEqual(['giftId', 'idempotencyKey', 'quantity']);
	});
	it('reserva: chave de idempotência precisa ser UUID', () => {
		expect(createReservationInputSchema.safeParse({ giftId: 'g1', quantity: 1, idempotencyKey: 'clique-duplo' }).success).toBe(false);
	});
	it('compra direta: URL obrigatória e notes limitadas', () => {
		const base = { giftId: 'g1', quantity: 1, idempotencyKey: UUID };
		expect(reportPurchaseInputSchema.safeParse(base).success).toBe(false);
		const ok = reportPurchaseInputSchema.parse({ ...base, reportedProductUrl: 'https://outra-loja.example/y', notes: 'comprei na promoção' });
		expect(ok.reportedProductUrl).toBe('https://outra-loja.example/y');
	});
	it('conversão: reportedProductUrl é opcional', () => {
		const base = { giftId: 'g1', reservationId: 'r1', idempotencyKey: UUID };
		expect(convertReservationInputSchema.safeParse(base).success).toBe(true);
	});
});

describe('adminPurchaseStatusInputSchema', () => {
	it('apenas estados administrativos válidos', () => {
		expect(adminPurchaseStatusInputSchema.safeParse({ purchaseId: 'p1', targetStatus: 'received' }).success).toBe(true);
		expect(adminPurchaseStatusInputSchema.safeParse({ purchaseId: 'p1', targetStatus: 'pending_review' }).success).toBe(false);
	});
});

describe('giftListQuerySchema (filtros + paginação)', () => {
	it('defaults seguros e limites', () => {
		const r = giftListQuerySchema.parse({});
		expect(r.page).toBe(1);
		expect(r.pageSize).toBe(24);
		expect(giftListQuerySchema.safeParse({ pageSize: 61 }).success).toBe(false);
		expect(giftListQuerySchema.safeParse({ page: 0 }).success).toBe(false);
	});
});