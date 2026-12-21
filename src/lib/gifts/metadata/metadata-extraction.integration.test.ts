/**
 * Integração — Extração de Metadados (bloco 05.5, §17).
 *
 * Comprova com o EMULADOR REAL + transporte INJETADO (zero rede):
 * - importação completa/parcial/bloqueada produces prévia tipada;
 * - importação NÃO cria presentes, reservas nem compras;
 * - importação NÃO altera documentos de presentes (versão/campos);
 * - atualização de metadados preserva alterações manuais;
 * - não autorizado é rejeitado antes de qualquer requisição externa.
 */

import { describe, expect, it } from 'vitest';
import { Readable } from 'node:stream';
import { makeTestEvent, makeTestGift, listReservations, listPurchases, rawGift } from '@/lib/gifts/operations/integration-helpers';
import { createImportService, ImportRejectedError } from './import-service';
import { buildMergeProposal, applyMerge } from './merge-policy';
import { FIXTURES } from './fixtures';
import type { TransportFn, TransportSpec } from './security/safe-http-client';

async function adminDb() {
	const { adminDb: db } = await import('@/lib/firebase/admin');
	return db;
}

async function countDocs(collection: 'gifts' | 'reservations' | 'purchases', eventId: string): Promise<number> {
	const { GIFT_COLLECTIONS } = await import('@/lib/gifts/collections');
	const snap = await (await adminDb()).collection(GIFT_COLLECTIONS.events).doc(eventId).collection(GIFT_COLLECTIONS[collection]).get();
	return snap.size;
}

function htmlResponse(body: string) {
	return {
		statusCode: 200,
		headers: { 'content-type': 'text/html; charset=utf-8' },
		body: Readable.from([Buffer.from(body, 'utf8')]),
	};
}

const fakeDns = (map: Record<string, string[]>) => async (hostname: string) => (map[hostname] ?? []).map((address) => ({ address }));

/** Transporte que conta chamadas e responde com a fixture escolhida. */
function fixtureTransport(fixture: string): { transport: TransportFn; calls: TransportSpec[] } {
	const calls: TransportSpec[] = [];
	const transport: TransportFn = async (spec) => {
		calls.push(spec);
		return htmlResponse(fixture);
	};
	return { transport, calls };
}

const PUBLIC_DNS = fakeDns({ 'loja-ficticia.example': ['93.184.216.34'] });

describe('Importação administrativa com emulador (§17)', () => {
	it('admin autorizado importa → prévia completa e banco INTACTO (itens 1, 6, 7, 8)', async () => {
		const eventId = await makeTestEvent();
		const giftId = await makeTestGift(eventId);
		const before = {
			gifts: await countDocs('gifts', eventId),
			reservations: await listReservations(eventId, (await rawGift(eventId, giftId)).version ? giftId : giftId),
			purchases: await listPurchases(eventId, giftId),
			gift: await rawGift(eventId, giftId),
		};
		const { transport, calls } = fixtureTransport(FIXTURES.jsonLdFull);
		const svc = createImportService({
			authorize: async () => 'admin-integracao',
			safeFetchDeps: { dnsLookup: PUBLIC_DNS, transport },
		});
		const preview = await svc.importUrl('https://loja-ficticia.example/produto/1');

		expect(preview.status).toBe('complete');
		expect(preview.metadata?.estimatedPriceInCents).toBe(129990);
		expect(calls.length).toBe(1);

		// Itens 6–8: nada criado nem alterado.
		expect(await countDocs('gifts', eventId)).toBe(before.gifts);
		expect(await listReservations(eventId, giftId)).toHaveLength(before.reservations.length);
		expect(await listPurchases(eventId, giftId)).toHaveLength(before.purchases.length);
		const after = await rawGift(eventId, giftId);
		expect(after.version).toBe(before.gift.version);
		expect(after.publicationStatus).toBe(before.gift.publicationStatus);
		expect(after.desiredQuantity).toBe(before.gift.desiredQuantity);
	});

	it('não autorizado → rejeitado ANTES de qualquer requisição externa (item 2)', async () => {
		const eventId = await makeTestEvent();
		const giftsBefore = await countDocs('gifts', eventId);
		const { transport, calls } = fixtureTransport(FIXTURES.jsonLdFull);
		const svc = createImportService({
			authorize: async () => {
				throw new Error('sem sessão');
			},
			safeFetchDeps: { dnsLookup: PUBLIC_DNS, transport },
		});
		await expect(svc.importUrl('https://loja-ficticia.example/produto/1')).rejects.toThrow('sem sessão');
		expect(calls.length).toBe(0);
		expect(await countDocs('gifts', eventId)).toBe(giftsBefore);
	});

	it('loja bloqueante → resultado controlado, sem efeito no banco (item 5)', async () => {
		const eventId = await makeTestEvent();
		const { transport } = fixtureTransport(FIXTURES.captchaPage);
		const svc = createImportService({
			authorize: async () => 'admin-integracao',
			safeFetchDeps: { dnsLookup: PUBLIC_DNS, transport },
		});
		const preview = await svc.importUrl('https://loja-ficticia.example/produto/1');
		expect(preview.status).toBe('store_blocked');
		expect(preview.metadata).toBeUndefined();
		expect(await countDocs('gifts', eventId)).toBe(0); // nada criado
	});

	it('limite de utilização → ImportRejectedError usage_limited (sem rede)', async () => {
		const { createRateLimiter } = await import('./rate-limit');
		const { transport, calls } = fixtureTransport(FIXTURES.jsonLdFull);
		const svc = createImportService({
			authorize: async () => 'admin-limite',
			safeFetchDeps: { dnsLookup: PUBLIC_DNS, transport },
			rateLimiters: {
				admin: createRateLimiter({ windowMs: 3_600_000, maxPerWindow: 1 }),
				guest: createRateLimiter({ windowMs: 3_600_000, maxPerWindow: 5 }),
				byDomain: createRateLimiter({ windowMs: 3_600_000, maxPerWindow: 5 }),
			},
		});
		await svc.importUrl('https://loja-ficticia.example/a');
		let rejected: unknown;
		try {
			await svc.importUrl('https://loja-ficticia.example/b');
		} catch (e) {
			rejected = e;
		}
		expect(rejected).toBeInstanceOf(ImportRejectedError);
		expect((rejected as ImportRejectedError).status).toBe('usage_limited');
		expect(calls.length).toBe(1);
	});

	it('atualização de metadados preserva alterações manuais (itens 9, 10)', async () => {
		const eventId = await makeTestEvent();
		const giftId = await makeTestGift(eventId, { title: 'Título Escolhido pelo Admin' });

		// Estado atual do presente + origens (título é manual).
		const current = { title: 'Título Escolhido pelo Admin' };
		const origins = { title: 'admin' as const };
		const extracted = { title: 'Fritadeira Global AirFry 4.5L', description: 'Fritadeira sem óleo' };

		const proposal = buildMergeProposal(current, origins, extracted);
		expect(proposal.conflictingFields).toContain('title');

		// Admin seleciona APENAS description; título manual intocado.
		const result = applyMerge({ proposal, selectedFields: ['description'], setOrigin: () => undefined });
		expect(result.updated).toEqual({ description: 'Fritadeira sem óleo' });
		expect(result.rejected).toContain('title');

		// Persiste somente o campo escolhido (simula a futura UI da ETAPA 06).
		const { Timestamp, FieldValue } = await import('firebase-admin/firestore');
		const { GIFT_COLLECTIONS } = await import('@/lib/gifts/collections');
		await (await adminDb())
			.collection(GIFT_COLLECTIONS.events)
			.doc(eventId)
			.collection(GIFT_COLLECTIONS.gifts)
			.doc(giftId)
			.update({ description: result.updated.description as string, updatedAt: FieldValue.serverTimestamp(), updatedAtSort: Timestamp.now() });

		const snap = await (await adminDb())
			.collection(GIFT_COLLECTIONS.events)
			.doc(eventId)
			.collection(GIFT_COLLECTIONS.gifts)
			.doc(giftId)
			.get();
		expect(snap.data()?.title).toBe('Título Escolhido pelo Admin'); // preservado
		expect(snap.data()?.description).toBe('Fritadeira sem óleo'); // aplicado
	});

	it('metadados inválidos não comprometem o domínio (item 9)', async () => {
		const eventId = await makeTestEvent();
		const giftId = await makeTestGift(eventId);
		// Proposta com valores "estranhos" (lengths já sanitizados a montante)
		// não pode lançar nem corromper o documento existente.
		const proposal = buildMergeProposal({}, {}, { title: 'X'.repeat(300), estimatedPriceInCents: 1 });
		const result = applyMerge({ proposal, selectedFields: ['title', 'estimatedPriceInCents'], setOrigin: () => undefined });
		expect(Object.keys(result.updated).length).toBeGreaterThan(0);
		const gift = await rawGift(eventId, giftId);
		expect(gift.version).toBe(0); // leitura não altera nada
	});
});
