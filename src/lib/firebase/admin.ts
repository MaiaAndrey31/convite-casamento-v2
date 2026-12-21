/**
 * Firebase Admin SDK — Configuração para uso exclusivo no servidor
 *
 * IMPORTANTE: Nunca importe este módulo em Client Components.
 * Use apenas em Server Actions, Route Handlers e Middleware.
 *
 * ETAPA 03: configuração validada por `env.ts`:
 * - Projeto original (casamento-2d790) é rejeitado com erro explícito.
 * - Application Default Credentials NÃO são aceitas (poderiam apontar para
 *   qualquer projeto da máquina, incluindo o original).
 * - Modo emulator: FIRESTORE_EMULATOR_HOST / FIREBASE_AUTH_EMULATOR_HOST /
 *   FIREBASE_STORAGE_EMULATOR_HOST são usados automaticamente pelo Admin SDK
 *   quando definidos; exijimos project id "demo-*" e ausência de credencial real.
 * - Produção: exige credencial explícita e project id coerente com o Client SDK.
 */

import 'server-only';

import * as fs from 'fs';

import { initializeApp, getApps, cert, type App } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { getStorage, type Storage } from 'firebase-admin/storage';

import {
	resolveAdminConfig,
	snapshotEnv,
	assertNoForbiddenProjectId,
	assertTokenSalt,
	FirebaseConfigError,
	type FirebaseEnvSnapshot,
} from '@/lib/firebase/env';

/** Extrai o project_id de um service account JSON (sem expor conteúdo). */
function readProjectIdFromJson(json: string, context: string): string | null {
	try {
		const parsed = JSON.parse(json) as { project_id?: string };
		return typeof parsed.project_id === 'string' ? parsed.project_id : null;
	} catch {
		throw new FirebaseConfigError('INVALID_SERVICE_ACCOUNT_JSON', `[${context}] FIREBASE_SERVICE_ACCOUNT_JSON contém JSON inválido.`);
	}
}

/** Extrai o project_id de um arquivo de credenciais (sem expor conteúdo). */
function readProjectIdFromPath(path: string, context: string): string | null {
	try {
		const raw = fs.readFileSync(path, 'utf8');
		const parsed = JSON.parse(raw) as { project_id?: string };
		return typeof parsed.project_id === 'string' ? parsed.project_id : null;
	} catch {
		throw new FirebaseConfigError(
			'UNREADABLE_CREDENTIALS_FILE',
			`[${context}] Não foi possível ler/parsear o arquivo indicado por GOOGLE_APPLICATION_CREDENTIALS.`,
		);
	}
}

function getAdminConfig(env: FirebaseEnvSnapshot = snapshotEnv()) {
	const resolved = resolveAdminConfig(env);
	const storageBucket = resolved.storageBucket;

	// Modo emulator: initializeApp apenas com projectId; os hosts de emulador
	// (FIRESTORE_EMULATOR_HOST etc.) são detectados automaticamente pelo SDK.
	if (resolved.useEmulatorAdmin) {
		return { projectId: resolved.projectId, storageBucket };
	}

	// Produção: credencial explícita obrigatória (JSON ou caminho).
	if (resolved.serviceAccountJson) {
		const saProjectId = readProjectIdFromJson(resolved.serviceAccountJson, 'admin-sdk');
		if (saProjectId) {
			assertNoForbiddenProjectId(saProjectId, 'admin-sdk/service-account');
			if (saProjectId !== resolved.projectId) {
				throw new FirebaseConfigError(
					'PROJECT_ID_MISMATCH',
					'[admin-sdk] Divergência: a service account pertence ao projeto "' +
						saProjectId +
						'" mas NEXT_PUBLIC_FIREBASE_PROJECT_ID é "' +
						resolved.projectId +
						'". Client SDK e Admin SDK devem usar o MESMO projeto.',
				);
			}
		}
		return {
			credential: cert(JSON.parse(resolved.serviceAccountJson)),
			storageBucket,
		};
	}

	if (resolved.googleCredentialsPath) {
		const saProjectId = readProjectIdFromPath(resolved.googleCredentialsPath, 'admin-sdk');
		if (saProjectId) {
			assertNoForbiddenProjectId(saProjectId, 'admin-sdk/credentials-file');
			if (saProjectId !== resolved.projectId) {
				throw new FirebaseConfigError(
					'PROJECT_ID_MISMATCH',
					'[admin-sdk] Divergência: o arquivo de credenciais pertence ao projeto "' +
						saProjectId +
						'" mas NEXT_PUBLIC_FIREBASE_PROJECT_ID é "' +
						resolved.projectId +
						'".',
				);
			}
		}
		return {
			credential: cert(resolved.googleCredentialsPath),
			storageBucket,
		};
	}

	// Inalcançável: resolveAdminConfig já exige credencial no modo produção.
	throw new FirebaseConfigError('ADMIN_MISSING_CREDENTIALS', '[admin-sdk] Nenhuma credencial explícita configurada.');
}

// Singleton pattern (proteção contra hot reload)
let app: App;
let adminAuth: Auth;
let adminDb: Firestore;
let adminStorage: Storage;

if (!getApps().length) {
	app = initializeApp(getAdminConfig());
	adminAuth = getAuth(app);
	adminDb = getFirestore(app);
	adminStorage = getStorage(app);

	// Configurar timezone padrão para queries de data
	adminDb.settings({ ignoreUndefinedProperties: true });
} else {
	app = getApps()[0];
	adminAuth = getAuth(app);
	adminDb = getFirestore(app);
	adminStorage = getStorage(app);
}

export { app as adminApp, adminAuth, adminDb, adminStorage };

// ============================================================================
// HELPERS DE SEGURANÇA
// ============================================================================

/**
 * Verifica se um UID é administrador autorizado.
 * Consulta a coleção `admins/{uid}` no Firestore.
 */
export async function isAdmin(uid: string): Promise<boolean> {
	try {
		const doc = await adminDb.collection('admins').doc(uid).get();
		return doc.exists && doc.data()?.active === true;
	} catch {
		return false;
	}
}

/**
 * Obtém o perfil completo do admin/validador.
 * Retorna null se o documento não existir.
 *
 * COMPATIBILIDADE COM LEGADOS:
 * - Documentos sem `type` → tratados como `type: 'admin'`
 * - Documentos sem `role` mas com `active: true` → tratados como `role: 'owner'`
 *   (preserva acesso dos primeiros admins criados via seed antes do campo role existir)
 */
export async function getAdminProfile(
	uid: string,
): Promise<{ role: import('@/types').AdminRole; type: import('@/types').AccountType; active: boolean } | null> {
	try {
		const doc = await adminDb.collection('admins').doc(uid).get();
		if (!doc.exists) return null;

		const data = doc.data();
		const active = Boolean(data?.active);

		// Legado: sem role definido → owner (primeiros admins)
		const role = (data?.role as import('@/types').AdminRole) || 'owner';

		// Legado: sem type definido → admin
		const type = (data?.type as import('@/types').AccountType) || 'admin';

		return { role, type, active };
	} catch {
		return null;
	}
}

/**
 * Verifica token de ID do Firebase e retorna o UID se válido.
 * Lança erro se o token for inválido ou expirado.
 */
export async function verifyIdToken(idToken: string): Promise<string> {
	const decoded = await adminAuth.verifyIdToken(idToken);
	return decoded.uid;
}

/**
 * Gera hash SHA-256 para tokens de convite.
 * Nunca armazene tokens em claro no Firestore.
 * TOKEN_SALT é obrigatório (sem fallback para sal vazio).
 */
export async function hashToken(token: string): Promise<string> {
	assertTokenSalt();
	const encoder = new TextEncoder();
	const data = encoder.encode(token + process.env.TOKEN_SALT);
	const hashBuffer = await crypto.subtle.digest('SHA-256', data);
	const hashArray = Array.from(new Uint8Array(hashBuffer));
	return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Gera token criptograficamente seguro para convites.
 * Formato: 32 caracteres hexadecimais.
 */
export function generateSecureToken(): string {
	const array = new Uint8Array(16);
	crypto.getRandomValues(array);
	return Array.from(array).map(b => b.toString(16).padStart(2, '0')).join('');
}
