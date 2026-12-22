#!/usr/bin/env node
/**
 * Seed de HOMOLOGAÇÃO — projeto real convite-casamento-v2 (ETAPA 10.4)
 *
 * Cria dados 100% fictícios e idempotentes:
 *  - evento homologacao-v2 (status published, giftRegistry habilitado)
 *  - usuário admin (email/senha) + documento admins/{uid} owner/active
 *  - categorias e presentes de exemplo (published/draft)
 *
 * Uso: FIREBASE_SERVICE_ACCOUNT_JSON=... NEXT_PUBLIC_EVENT_ID=homologacao-v2 \
 *      TOKEN_SALT=... node scripts/homolog-seed.mjs
 *
 * Proteções: exige FIREBASE_SERVICE_ACCOUNT_JSON, rejeita projeto original
 * e exige NEXT_PUBLIC_EVENT_ID=homologacao-v2.
 */
import { createHash } from 'node:crypto';
import { initializeApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

function die(msg) { console.error(`\n[homolog-seed BLOQUEADO] ${msg}\n`); process.exit(1); }

const saJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
const eventId = process.env.NEXT_PUBLIC_EVENT_ID || '';
const tokenSalt = process.env.TOKEN_SALT || '';

if (!saJson) die('FIREBASE_SERVICE_ACCOUNT_JSON ausente.');
if (eventId !== 'homologacao-v2') die(`NEXT_PUBLIC_EVENT_ID deve ser "homologacao-v2" (recebido: ${eventId || '(vazio)'}).`);
if (!tokenSalt) die('TOKEN_SALT ausente.');

let sa;
try { sa = JSON.parse(saJson); } catch { die('FIREBASE_SERVICE_ACCOUNT_JSON inválido.'); }
if (sa.project_id !== 'convite-casamento-v2') die(`project_id da service account deve ser convite-casamento-v2 (recebido: ${sa.project_id}).`);

const app = initializeApp({ credential: cert(sa) });
const auth = getAuth(app);
const db = getFirestore(app);

const ADMIN_EMAIL = 'admin@homologacao-v2.local';
const ADMIN_PASSWORD = 'Homologacao-V2-2026!';
const FIXED_TS = Timestamp.fromDate(new Date('2026-12-22T12:00:00Z'));

function hashToken(token) {
  return createHash('sha256').update(token + tokenSalt, 'utf8').digest('hex');
}

async function main() {
  console.log(`[homolog-seed] Projeto: ${sa.project_id}, evento: ${eventId}`);

  // 1. Admin Auth (idempotente)
  let uid;
  try {
    const user = await auth.createUser({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD, displayName: 'Admin Homologação', emailVerified: true });
    uid = user.uid;
    console.log(`[homolog-seed] Admin Auth criado: ${ADMIN_EMAIL} (uid ${uid})`);
  } catch (e) {
    if (e.code === 'auth/email-already-exists' || /already exists/i.test(e.message || '')) {
      const existing = await auth.getUserByEmail(ADMIN_EMAIL);
      uid = existing.uid;
      await auth.updateUser(uid, { password: ADMIN_PASSWORD, displayName: 'Admin Homologação', emailVerified: true });
      console.log(`[homolog-seed] Admin já existe — senha atualizada (uid ${uid})`);
    } else throw e;
  }

  // 2. Documento do evento (fictício)
  const eventRef = db.collection('events').doc(eventId);
  await eventRef.set({
    eventId,
    coupleNames: 'Noivos Homologação (fictício)',
    eventDate: '2027-06-15T16:30:00-03:00',
    timezone: 'America/Sao_Paulo',
    ceremonyTime: '16:30',
    receptionTime: '18:00',
    venueName: 'Salão Homologação',
    venueAddress: 'Rua Fictícia, 123 — Cidade Exemplo',
    mapsUrl: '',
    wazeUrl: '',
    dressCode: 'Esporte fino',
    rsvpDeadline: '2027-05-15T23:59:00-03:00',
    rsvpEnabled: true,
    checkInEnabled: false,
    status: 'published',
    heroMessage: 'Bem-vindos à homologação (dados fictícios).',
    heroVerse: '',
    heroVerseReference: '',
    closingMessage: 'Obrigado por testar a homologação!',
    closingVerse: '',
    closingVerseReference: '',
    storyTitle: 'Nossa História (homologação)',
    storySubtitle: '',
    storyFullText: 'Conteúdo fictício para homologação.',
    storyTimeline: [],
    giftRegistry: {
      enabled: true,
      title: 'Lista de Presentes — Homologação',
      description: 'Presentes fictícios para validação.',
      reservationEnabled: true,
      reservationDurationMinutes: 1440,
      hideFullyPurchased: true,
      showEstimatedPrices: true,
      deliveryInstructions: 'Entregar na recepção (fictício).',
      allowPurchaseWithoutReservation: true,
    },
    createdAt: FIXED_TS,
    updatedAt: FIXED_TS,
  }, { merge: true });
  console.log(`[homolog-seed] Evento ${eventId} criado/atualizado.`);

  // 3. Admin no Firestore
  await db.collection('admins').doc(uid).set({
    email: ADMIN_EMAIL,
    displayName: 'Admin Homologação',
    role: 'owner',
    type: 'admin',
    active: true,
    createdAt: FIXED_TS,
    updatedAt: FIXED_TS,
  }, { merge: true });
  console.log('[homolog-seed] Documento admins/{uid} criado.');

  // 4. Categorias e presentes fictícios
  const now = Timestamp.now();
  const categories = [
    ['homolog-cat-cozinha', 'Cozinha Homologação', 'cozinha-homologacao', 'Itens de cozinha fictícios'],
    ['homolog-cat-quarto', 'Quarto Homologação', 'quarto-homologacao', 'Itens de quarto fictícios'],
  ];
  for (const [id, name, slug, description] of categories) {
    await eventRef.collection('giftCategories').doc(id).set({
      eventId, name, slug, description,
      sortOrder: categories.findIndex((c) => c[0] === id),
      active: true, createdAt: now, updatedAt: now,
    });
  }
  const gifts = [
    ['homolog-gift-001', 'Fritadeira Homologação 4,5L', 'Presente fictício para homologação', 'https://loja-homologacao.example/produto/fritadeira', 'Loja Homologação', 'loja-homologacao.example', 'homolog-cat-cozinha', 15990, 'BRL', 2, 'published', true, 0],
    ['homolog-gift-002', 'Jogo de Panelas Homologação', 'Presente fictício para homologação', 'https://loja-homologacao.example/produto/panelas', 'Loja Homologação', 'loja-homologacao.example', 'homolog-cat-cozinha', 8990, 'BRL', 3, 'published', false, 1],
    ['homolog-gift-003', 'Colcha Homologação', 'Presente fictício para homologação', 'https://loja-homologacao.example/produto/colcha', 'Loja Homologação', 'loja-homologacao.example', 'homolog-cat-quarto', undefined, undefined, 1, 'draft', false, 2],
  ];
  for (const [id, title, description, url, storeName, storeDomain, categoryId, price, currency, qty, status, featured, order] of gifts) {
    const doc = {
      eventId, title, description, productUrl: url, storeName, storeDomain, categoryId,
      desiredQuantity: qty, publicationStatus: status, featured, sortOrder: order,
      version: 0, createdAt: now, updatedAt: now, createdBy: 'homolog-seed', updatedBy: 'homolog-seed',
    };
    if (price !== undefined) { doc.estimatedPriceInCents = price; doc.currency = currency; }
    await eventRef.collection('gifts').doc(id).set(doc);
  }
  console.log(`[homolog-seed] ${categories.length} categorias e ${gifts.length} presentes criados.`);

  // 5. Convite de exemplo (token fictício)
  const inviteToken = 'homolog-token-0001';
  await eventRef.collection('invitations').doc('homolog-invite-001').set({
    eventId,
    displayName: 'Convidado Homologação (fictício)',
    guestIds: ['homolog-guest-001'],
    maxCompanions: 1,
    invitationStatus: 'active',
    tokenHash: hashToken(inviteToken),
    tokenExpiresAt: '2027-12-31T23:59:59-03:00',
    category: 'amigos_noivo',
    createdAt: FIXED_TS,
    updatedAt: FIXED_TS,
  });
  console.log(`[homolog-seed] Convite de exemplo criado (token: ${inviteToken}).`);

  console.log('\n[homolog-seed] CONCLUÍDO.');
  console.log(`  Admin: ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}`);
  console.log(`  Evento: ${eventId} (status published, giftRegistry enabled)`);
}

main().then(() => process.exit(0)).catch((e) => { console.error('[homolog-seed] FALHOU:', e?.message || e); process.exit(1); });
