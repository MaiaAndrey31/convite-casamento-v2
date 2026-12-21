#!/usr/bin/env node
/**
 * Seed DEMO da Lista de Presentes — restrito ao EMULADOR (ETAPA 06)
 *
 * Cria categorias, presentes (publicados/rascunho/sem preço/outra moeda),
 * 1 reserva ativa (expira em ~30 min, para o indicador "expirando em ≤1 h")
 * e 2 compras (1 informada + 1 pendente de revisão). IDs fixos `demo-*`:
 * idempotente (set sobrescreve).
 *
 * PROTEÇÕES (mesmo rigor do emulator-seed.mjs): exige emulador localhost,
 * projeto com prefixo demo-, rejeita o projeto original e credenciais reais.
 *
 * Uso: npm run gift:demo-seed   (emulador rodando + seed principal antes)
 */

import { initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

const FORBIDDEN_PROJECT_IDS = ['casamento-2d790'];
function die(message) {
	console.error(`\n[gift-demo-seed BLOQUEADO] ${message}\n`);
	process.exit(1);
}

const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST || '';
const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || '';
if (!/^(127\.0\.0\.1|localhost):\d+$/.test(emulatorHost)) die('FIRESTORE_EMULATOR_HOST não aponta para localhost.');
if (process.env.NEXT_PUBLIC_USE_EMULATOR !== 'true') die('NEXT_PUBLIC_USE_EMULATOR ≠ true.');
if (!projectId.startsWith('demo-') || FORBIDDEN_PROJECT_IDS.includes(projectId)) die(`Project id não é demo: ${projectId || '(vazio)'}.`);
if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || process.env.GOOGLE_APPLICATION_CREDENTIALS) die('Credencial real no ambiente — bloqueado.');

initializeApp({ projectId });
const db = getFirestore();
const EVENT_ID = process.env.NEXT_PUBLIC_EVENT_ID || 'demo-evento-v2';
const event = db.collection('events').doc(EVENT_ID);
const col = (name) => event.collection(name);
const now = Timestamp.now();
const in30m = Timestamp.fromMillis(Date.now() + 30 * 60 * 1000);

// Lista habilitada no evento demo (permite testar ciclo completo no painel).
await event.set({ giftRegistry: { enabled: true, openingMessage: 'Lista de presentes dos noivos', thankYouMessage: 'Obrigado pelo presente!' } }, { merge: true });

const categories = [
	['demo-cat-cozinha', 'Utensílios de Cozinha', 'cozinha', 'Panelas, jarras e itens de cozinha'],
	['demo-cat-eletro', 'Eletrodomésticos', 'eletrodomesticos', 'Pequenos eletrodomésticos'],
	['demo-cat-quarto', 'Quarto e Banheiro', 'quarto-banheiro', 'Roupas de cama e itens de banheiro'],
];
for (const [id, name, slug, description] of categories) {
	await col('giftCategories').doc(id).set({ eventId: EVENT_ID, name, slug, description, sortOrder: categories.findIndex(([, n]) => n === name), active: true, createdAt: now, updatedAt: now });
}

const gifts = [
	['demo-gift-fritadeira', 'Fritadeira Elétrica 4,5L', 'Eletrodoméstico principal', 'https://loja-ficticia.example/produto/fritadeira', 'Loja Fictícia', 'loja-ficticia.example', 'demo-cat-eletro', 15990, 'BRL', 2, 'published', true, 0, 'https://loja-ficticia.example/img/fritadeira.webp'],
	['demo-gift-panelas', 'Jogo de Panelas Antiaderente 5 peças', 'Jogo completo', 'https://cozinha-demo.example/panelas', 'Cozinha Demo', 'cozinha-demo.example', 'demo-cat-cozinha', 8990, 'BRL', 3, 'published', false, 1, undefined],
	['demo-gift-colcha', 'Colcha de Cama Queen', undefined, 'https://loja-ficticia.example/produto/colcha', 'Loja Fictícia', 'loja-ficticia.example', 'demo-cat-quarto', undefined, undefined, 1, 'draft', false, 2, undefined],
	['demo-gift-manta', 'Manta para Sofá (importada USD)', undefined, 'https://shop-demo.example/manta', 'Shop Demo', 'shop-demo.example', 'demo-cat-cozinha', 4500, 'USD', 1, 'published', false, 3, undefined],
];
for (const [id, title, description, url, storeName, storeDomain, categoryId, price, currency, qty, status, featured, order, imageUrl] of gifts) {
	const doc = {
		eventId: EVENT_ID, title, productUrl: url, storeName, storeDomain, categoryId,
		desiredQuantity: qty, publicationStatus: status, featured, sortOrder: order, version: 0,
		createdAt: now, updatedAt: now, createdBy: 'demo-seed', updatedBy: 'demo-seed',
	};
	if (description) doc.description = description;
	if (price !== undefined) { doc.estimatedPriceInCents = price; doc.currency = currency; }
	if (imageUrl) doc.imageUrl = imageUrl;
	await col('gifts').doc(id).set(doc);
}

await col('giftReservations').doc('demo-res-fritadeira').set({
	eventId: EVENT_ID, giftId: 'demo-gift-fritadeira', invitationId: 'demo-inv-0001', quantity: 1,
	status: 'active', createdAt: now, expiresAt: in30m, updatedAt: now, idempotencyKey: 'demo-res-fritadeira',
});
await col('giftPurchases').doc('demo-pur-panelas').set({
	eventId: EVENT_ID, giftId: 'demo-gift-panelas', quantity: 1,
	reportedProductUrl: 'https://cozinha-demo.example/panelas-5pecas', productMatchStatus: 'matched',
	status: 'reported', createdAt: now, updatedAt: now, idempotencyKey: 'demo-pur-panelas', source: 'guest',
});
await col('giftPurchases').doc('demo-pur-manta').set({
	eventId: EVENT_ID, giftId: 'demo-gift-manta', quantity: 1,
	reportedProductUrl: 'https://shop-demo.example/manta-vermelha', productMatchStatus: 'needs_review',
	status: 'pending_review', notes: 'Declaração após expiração — sem disponibilidade no momento.',
	createdAt: now, updatedAt: now, idempotencyKey: 'demo-pur-manta', source: 'guest',
});

console.log(`[gift-demo-seed] OK — 3 categorias, 4 presentes, 1 reserva, 2 compras em ${EVENT_ID} (emulador).`);