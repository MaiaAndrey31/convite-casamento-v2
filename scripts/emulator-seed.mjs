#!/usr/bin/env node
/**
 * Seed do ambiente local (Firebase Emulator Suite) — ETAPA 03
 *
 * Cria DADOS FICTÍCIOS determinísticos e idempotentes no emulador:
 * evento demo, admin fictício (Auth + doc admins), convites com tokens,
 * convidados titulares/acompanhantes, RSVP confirmado, solicitação de
 * acompanhante extra, participantes especiais, mesas + atribuições,
 * check-in de exemplo e recados (aprovado + pendente).
 *
 * PROTEÇÕES (falham ANTES de qualquer escrita):
 *  1. Exige FIRESTORE_EMULATOR_HOST apontando para localhost.
 *  2. Exige NEXT_PUBLIC_USE_EMULATOR=true.
 *  3. Exige project id com prefixo "demo-".
 *  4. Rejeita o identificador do projeto original (casamento-2d790).
 *  5. Rejeita a presença de credenciais reais (service account/ADC).
 *
 * NÃO contém dados reais do casamento original. NÃO cria coleções da
 * Lista de Presentes (modelagem na ETAPA 04).
 *
 * Uso: npm run emulator:seed   (emulador precisa estar rodando)
 */

import { createHash } from 'node:crypto';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

// ============================================================================
// PROTEÇÕES — avaliadas antes de inicializar qualquer SDK
// ============================================================================
const FORBIDDEN_PROJECT_IDS = ['casamento-2d790'];

function die(message) {
	console.error(`\n[seed-BLOQUEADO] ${message}\n`);
	process.exit(1);
}

const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST || '';
const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || '';

if (!emulatorHost) {
	die('FIRESTORE_EMULATOR_HOST não definido. O seed só executa contra o Emulator Suite local. Inicie com: npm run emulator:start');
}
if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(emulatorHost)) {
	die(`FIRESTORE_EMULATOR_HOST="${emulatorHost}" não aponta para localhost. Seed proibido fora do emulador local.`);
}
if (process.env.NEXT_PUBLIC_USE_EMULATOR !== 'true') {
	die('NEXT_PUBLIC_USE_EMULATOR precisa ser "true" para executar o seed.');
}
if (FORBIDDEN_PROJECT_IDS.includes(projectId)) {
	die(`O projeto "${projectId}" é a infraestrutura ORIGINAL e é proibido. O seed só roda em projeto demo local.`);
}
if (!projectId.startsWith('demo-')) {
	die(`Project id "${projectId || '(vazio)'}" não tem prefixo "demo-". O seed só popula projetos demo locais.`);
}
if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || process.env.GOOGLE_APPLICATION_CREDENTIALS) {
	die('Credenciais reais detectadas no ambiente. O seed de desenvolvimento não deve ter credencial real.');
}

// ============================================================================
// CONSTANTES DO SEED (100% fictícias e determinísticas)
// ============================================================================
const EVENT_ID = process.env.NEXT_PUBLIC_EVENT_ID || 'demo-evento-v2';
const TOKEN_SALT = process.env.TOKEN_SALT;
if (!TOKEN_SALT) {
	die('TOKEN_SALT ausente (necessário para hash dos tokens de convite). Verifique o .env.local.');
}

const FIXED_TS = '2026-01-01T00:00:00.000Z';
const ADMIN = {
	uid: 'demo-admin-uid',
	email: 'admin@demo.local',
	password: 'demo-password-12345', // FICTÍCIO — exclusivo do emulador local
	displayName: 'Admin Demo (local)',
};

// hashToken idêntico ao de src/lib/firebase/admin.ts (SHA-256 de token+salt)
function hashToken(token) {
	return createHash('sha256').update(token + TOKEN_SALT, 'utf8').digest('hex');
}

const INVITES = [
	{
		id: 'demo-invite-001',
		token: 'demo-token-alfa-0001',
		displayName: 'Família Exemplo (Convite 1)',
		category: 'familia_noiva',
		maxCompanions: 2,
		guests: [
			{ id: 'demo-guest-001', fullName: 'Convidada Exemplo A', primary: true },
			{ id: 'demo-guest-002', fullName: 'Convidado Exemplo B', primary: false },
		],
		rsvp: {
			status: 'confirmed',
			guestIds: ['demo-guest-001', 'demo-guest-002'],
			companions: [{ name: 'Convidado Exemplo B', isMinor: false, participantId: 'demo-guest-002' }],
		},
	},
	{
		id: 'demo-invite-002',
		token: 'demo-token-bravo-0002',
		displayName: 'Senhor Exemplo (Convite 2)',
		category: 'amigos_noivo',
		maxCompanions: 1,
		guests: [{ id: 'demo-guest-003', fullName: 'Convidado Exemplo C', primary: true }],
		rsvp: null, // sem confirmação — para testar o fluxo de RSVP
	},
	{
		id: 'demo-invite-003',
		token: 'demo-token-charlie-0003',
		displayName: 'Dona Exemplo (Convite 3)',
		category: 'casal',
		maxCompanions: 2,
		guests: [
			{ id: 'demo-guest-004', fullName: 'Convidada Exemplo D', primary: true },
			{ id: 'demo-guest-005', fullName: 'Convidado Exemplo E', primary: false },
		],
		rsvp: null,
	},
];

const TABLES = [
	{ id: 'demo-table-01', name: 'Mesa Demo 01', capacity: 8 },
	{ id: 'demo-table-02', name: 'Mesa Demo 02', capacity: 6 },
];

// ============================================================================
// EXECUÇÃO
// ============================================================================
const app = initializeApp({ projectId });
const auth = getAuth(app);
const db = getFirestore(app);

async function main() {
	console.log(`[seed] Ambiente validado: projeto "${projectId}", evento "${EVENT_ID}", emulador ${emulatorHost}.`);

	// 1. Admin fictício no Authentication do emulador (idempotente)
	let uid = ADMIN.uid;
	try {
		await auth.createUser({
			uid: ADMIN.uid,
			email: ADMIN.email,
			password: ADMIN.password,
			displayName: ADMIN.displayName,
			emailVerified: true,
		});
		console.log(`[seed] Admin fictício criado: ${ADMIN.email} (uid ${uid})`);
	} catch (e) {
		if (e.code === 'auth/email-already-exists' || /already.exists/i.test(e.message || '')) {
			console.log('[seed] Admin fictício já existe — mantido (idempotente).');
		} else {
			throw e;
		}
	}

	const eventRef = db.collection('events').doc(EVENT_ID);

	// 2. Documento do evento (configurações + conteúdo) — fictício
	await eventRef.set({
		coupleNames: 'Andrey e Amanda (DEMO)',
		eventDate: '2026-12-31T16:30:00-03:00',
		timezone: 'America/Sao_Paulo',
		ceremonyTime: '16:30',
		receptionTime: '18:00',
		venueName: 'Salão de Festas Exemplo',
		venueAddress: 'Rua Exemplo, 123 — Cidade Exemplo',
		mapsUrl: '',
		wazeUrl: '',
		dressCode: 'Esporte fino',
		rsvpDeadline: '2026-11-30T23:59:00-03:00',
		rsvpEnabled: true,
		checkInEnabled: true,
		status: 'published',
		heroMessage: 'Bem-vindos ao ambiente de DESENVOLVIMENTO (dados fictícios).',
		heroVerse: '',
		heroVerseReference: '',
		closingMessage: 'Obrigado por testar o v2!',
		closingVerse: '',
		closingVerseReference: '',
		storyTitle: 'Nossa História (demo)',
		storySubtitle: '',
		storyFullText: 'Conteúdo fictício para desenvolvimento local.',
		storyTimeline: [],
		createdAt: FIXED_TS,
		updatedAt: FIXED_TS,
	});
	console.log(`[seed] Evento "${EVENT_ID}" criado/atualizado.`);

	// 3. Admin no Firestore (coleção admins)
	await db.collection('admins').doc(ADMIN.uid).set({
		email: ADMIN.email,
		displayName: ADMIN.displayName,
		role: 'owner',
		type: 'admin',
		active: true,
		createdAt: FIXED_TS,
	});
	console.log('[seed] Documento de admin (owner) criado.');

	// 4. Convites, tokens e convidados
	for (const invite of INVITES) {
		const guestIds = invite.guests.map((g) => g.id);
		await eventRef.collection('invitations').doc(invite.id).set({
			eventId: EVENT_ID,
			displayName: invite.displayName,
			guestIds,
			maxCompanions: invite.maxCompanions,
			invitationStatus: 'active',
			tokenHash: hashToken(invite.token),
			tokenExpiresAt: '2027-12-31T23:59:59-03:00',
			category: invite.category,
			createdAt: FIXED_TS,
			updatedAt: FIXED_TS,
		});
		for (const g of invite.guests) {
			await eventRef.collection('guests').doc(g.id).set({
				eventId: EVENT_ID,
				fullName: g.fullName,
				normalizedName: g.fullName.toLowerCase(),
				phone: '',
				invitationId: invite.id,
				category: invite.category,
				isPrimaryGuest: g.primary,
				maxCompanions: invite.maxCompanions,
				active: true,
				createdAt: FIXED_TS,
				updatedAt: FIXED_TS,
			});
		}
		console.log(`[seed] Convite ${invite.id} + ${guestIds.length} convidado(s). Token de acesso: ${invite.token}`);

		// 5. RSVP (apenas o convite confirmado)
		if (invite.rsvp) {
			await eventRef.collection('rsvps').doc(invite.id).set({
				eventId: EVENT_ID,
				invitationId: invite.id,
				attendanceStatus: invite.rsvp.status,
				confirmedGuestIds: invite.rsvp.guestIds,
				companions: invite.rsvp.companions,
				dietaryRestrictions: [],
				songSuggestion: 'Música de exemplo',
				personalMessage: 'Confirmação fictícia para teste local.',
				submittedAt: FIXED_TS,
				updatedAt: FIXED_TS,
				revision: 1,
			});
			console.log(`[seed] RSVP confirmado para ${invite.id}.`);
		}
	}

	// 6. Solicitação de acompanhante extra (pendente)
	await eventRef.collection('extraCompanionRequests').doc('demo-request-001').set({
		eventId: EVENT_ID,
		invitationId: 'demo-invite-002',
		companionName: 'Acompanhante Solicitado Exemplo',
		isMinor: false,
		age: null,
		note: 'Solicitação fictícia pendente para teste do fluxo de aprovação.',
		status: 'pending',
		requestedBy: 'demo-validator-uid',
		requestedByName: ADMIN.email,
		requestedAt: FIXED_TS,
		createdAt: FIXED_TS,
		updatedAt: FIXED_TS,
	});
	console.log('[seed] Solicitação de acompanhante extra pendente criada.');

	// 7. Participantes especiais
	const SPECIALS = [
		{ id: 'demo-special-noivo', fullName: 'Noivo Exemplo', category: 'groom' },
		{ id: 'demo-special-noiva', fullName: 'Noiva Exemplo', category: 'bride' },
	];
	for (const s of SPECIALS) {
		await eventRef.collection('specialParticipants').doc(s.id).set({
			eventId: EVENT_ID,
			fullName: s.fullName,
			normalizedName: s.fullName.toLowerCase(),
			category: s.category,
			active: true,
			createdAt: FIXED_TS,
			updatedAt: FIXED_TS,
		});
	}
	console.log('[seed] Participantes especiais criados.');

	// 8. Mesas + atribuições (convidados do convite 1 na Mesa Demo 01)
	for (const t of TABLES) {
		await eventRef.collection('tables').doc(t.id).set({
			eventId: EVENT_ID,
			name: t.name,
			capacity: t.capacity,
			createdAt: FIXED_TS,
			updatedAt: FIXED_TS,
			createdBy: ADMIN.uid,
		});
	}
	const ASSIGNMENTS = [
		{ id: 'demo-assign-001', tableId: 'demo-table-01', participantId: 'demo-guest-001', participantName: 'Convidada Exemplo A', participantType: 'titular', invitationId: 'demo-invite-001' },
		{ id: 'demo-assign-002', tableId: 'demo-table-01', participantId: 'demo-guest-002', participantName: 'Convidado Exemplo B', participantType: 'companion', invitationId: 'demo-invite-001' },
	];
	for (const a of ASSIGNMENTS) {
		await eventRef.collection('tableAssignments').doc(a.id).set({
			eventId: EVENT_ID,
			tableId: a.tableId,
			participantId: a.participantId,
			participantName: a.participantName,
			participantType: a.participantType,
			participantSource: 'rsvp',
			invitationId: a.invitationId,
			assignedAt: FIXED_TS,
			assignedBy: ADMIN.uid,
		});
	}
	console.log(`[seed] ${TABLES.length} mesas + ${ASSIGNMENTS.length} atribuições criadas.`);

	// 9. Check-in de exemplo (para testar prevenção de duplicidade)
	await eventRef.collection('checkins').doc('demo-checkin-001').set({
		eventId: EVENT_ID,
		invitationId: 'demo-invite-001',
		guestId: 'demo-guest-001',
		checkedInAt: FIXED_TS,
		checkedInBy: ADMIN.uid,
		status: 'valid',
	});
	console.log('[seed] Check-in de exemplo criado (demo-guest-001).');

	// 10. Recados (1 aprovado + 1 pendente)
	await eventRef.collection('messages').doc('demo-message-001').set({
		eventId: EVENT_ID,
		authorName: 'Amigo Exemplo',
		message: 'Recado fictício aprovado para teste da moderação local.',
		invitationId: 'demo-invite-001',
		moderationStatus: 'approved',
		createdAt: FIXED_TS,
		approvedAt: FIXED_TS,
		approvedBy: ADMIN.uid,
	});
	await eventRef.collection('messages').doc('demo-message-002').set({
		eventId: EVENT_ID,
		authorName: 'Amiga Exemplo',
		message: 'Recado fictício pendente para teste da fila de moderação.',
		moderationStatus: 'pending',
		createdAt: FIXED_TS,
	});
	console.log('[seed] Recados (1 aprovado, 1 pendente) criados.');

	console.log('\n[seed] CONCLUÍDO. Credenciais de DESENVOLVIMENTO (fictícias):');
	console.log(`  Painel:  http://localhost:3000/admin/login`);
	console.log(`  Login:   ${ADMIN.email}`);
	console.log(`  Senha:   ${ADMIN.password}  (fictícia — só funciona no emulador)`);
	console.log(`  Convites de teste: /convite/demo-token-alfa-0001, /convite/demo-token-bravo-0002, /convite/demo-token-charlie-0003`);
	console.log(`  Emulator UI: http://127.0.0.1:4000`);
}

main()
	.then(() => process.exit(0))
	.catch((e) => {
		console.error('\n[seed] FALHOU:', e?.message || e);
		process.exit(1);
	});
