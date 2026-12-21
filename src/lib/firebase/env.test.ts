/**
 * Testes de ISOLAMENTO (ETAPA 03) — configuração centralizada do Firebase
 *
 * Comprovam, com a lógica REAL implementada (não verificação de strings):
 *  1. Client SDK usa o emulador quando configurado (resolveClientConfig → modo emulator).
 *  2. Admin SDK usa o emulador (resolveAdminConfig → useEmulatorAdmin; admin.ts
 *     inicializa sem credencial real quando FIRESTORE_EMULATOR_HOST está definido).
 *  3. O projeto original (casamento-2d790) é REJEITADO em client, admin e evento.
 *  4. Configurações divergentes (service account de outro projeto) são rejeitadas.
 *  5. Ausência de configuração não provoca fallback para produção: erro explícito.
 *  6. O seed não executa fora do emulador (spawn real do script com ambiente hostil).
 *  7. TOKEN_SALT ausente é rejeitado (sem hash com sal vazio).
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';

const execFileAsync = promisify(execFile);

// Mock global do server-only (necessário para importar admin.ts nos testes)
vi.mock('server-only', () => ({}));

import {
	resolveClientConfig,
	resolveAdminConfig,
	snapshotEnv,
	assertTokenSalt,
	assertNoForbiddenProjectId,
	getEventIdGuard,
	FirebaseConfigError,
} from './env';

// ============================================================================
// Helpers
// ============================================================================
const ORIGINAL_PROJECT = 'casamento-2d790';
const DEMO_ENV_BASE = {
	NEXT_PUBLIC_USE_EMULATOR: 'true',
	NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'demo-convite-casamento-v2',
	NEXT_PUBLIC_FIREBASE_API_KEY: 'demo-api-key',
	NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: 'demo-convite-casamento-v2.firebaseapp.com',
	NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: 'demo-convite-casamento-v2.appspot.com',
	NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: '000000000000',
	NEXT_PUBLIC_FIREBASE_APP_ID: '1:0:web:demo',
	FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080',
	FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
	NEXT_PUBLIC_EVENT_ID: 'demo-evento-v2',
	TOKEN_SALT: 'dev-only-salt',
};

function env(overrides: Record<string, string | undefined> = {}) {
	const merged: Record<string, string | undefined> = { ...DEMO_ENV_BASE, ...overrides };
	// undefined remove a chave (simula variável ausente)
	for (const k of Object.keys(merged)) if (merged[k] === undefined) delete merged[k];
	return snapshotEnv(merged as NodeJS.ProcessEnv);
}

// ============================================================================
// 1–2. Emulador: client e admin resolvem para o modo emulator
// ============================================================================
describe('Modo emulator (client + admin)', () => {
	it('resolveClientConfig retorna modo emulator com config demo completa', () => {
		const cfg = resolveClientConfig(env());
		expect(cfg.mode).toBe('emulator');
		expect(cfg.projectId).toBe('demo-convite-casamento-v2');
	});

	it('resolveAdminConfig retorna useEmulatorAdmin=true com FIRESTORE_EMULATOR_HOST', () => {
		const cfg = resolveAdminConfig(env());
		expect(cfg.mode).toBe('emulator');
		expect(cfg.useEmulatorAdmin).toBe(true);
		expect(cfg.projectId).toBe('demo-convite-casamento-v2');
	});

	it('Admin sem FIRESTORE_EMULATOR_HOST mas com USE_EMULATOR=true exige projeto demo', () => {
		expect(() => resolveAdminConfig(env({ FIRESTORE_EMULATOR_HOST: undefined }))).not.toThrow();
		expect(() =>
			resolveAdminConfig(env({ NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'meu-projeto-real' })),
		).toThrow(FirebaseConfigError);
	});
});

// ============================================================================
// 3. Projeto original rejeitado em todas as frentes
// ============================================================================
describe('Rejeição do projeto original', () => {
	it('resolveClientConfig rejeita casamento-2d790', () => {
		expect(() =>
			resolveClientConfig(env({ NEXT_PUBLIC_FIREBASE_PROJECT_ID: ORIGINAL_PROJECT, NEXT_PUBLIC_USE_EMULATOR: 'false' })),
		).toThrow(FirebaseConfigError);
		try {
			resolveClientConfig(env({ NEXT_PUBLIC_FIREBASE_PROJECT_ID: ORIGINAL_PROJECT, NEXT_PUBLIC_USE_EMULATOR: 'false' }));
		} catch (e) {
			expect((e as FirebaseConfigError).code).toBe('FORBIDDEN_PROJECT');
		}
	});

	it('resolveAdminConfig rejeita casamento-2d790', () => {
		expect(() =>
			resolveAdminConfig(env({ NEXT_PUBLIC_FIREBASE_PROJECT_ID: ORIGINAL_PROJECT, FIRESTORE_EMULATOR_HOST: undefined })),
		).toThrow(FirebaseConfigError);
	});

	it('Emulador com project id não-demo é rejeitado (não serve para produção nem original)', () => {
		expect(() =>
			resolveClientConfig(env({ NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'qualquer-producao' })),
		).toThrow(FirebaseConfigError);
	});

	it('Service account herdada (JSON contendo o projeto original) é rejeitada', () => {
		expect(() =>
			resolveClientConfig(
				env({ FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({ project_id: ORIGINAL_PROJECT }) }),
			),
		).toThrow(FirebaseConfigError);
		try {
			resolveClientConfig(env({ FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({ project_id: ORIGINAL_PROJECT }) }));
		} catch (e) {
			expect((e as FirebaseConfigError).code).toBe('INHERITED_CREDENTIALS');
		}
	});

	it('Caminho de credencial contendo o projeto original é rejeitado', () => {
		expect(() =>
			resolveAdminConfig(env({ GOOGLE_APPLICATION_CREDENTIALS: `C:/keys/${ORIGINAL_PROJECT}-adminsdk.json` })),
		).toThrow(FirebaseConfigError);
	});

	it('assertNoForbiddenProjectId lança para o identificador original', () => {
		expect(() => assertNoForbiddenProjectId(ORIGINAL_PROJECT, 'teste')).toThrow(/ORIGINAL/);
	});
});

// ============================================================================
// 4. Divergência client × admin rejeitada (via admin.ts real)
// ============================================================================
describe('Divergência de projeto (service account × env)', () => {
	it('Project mismatch é detectado pela lógica de admin (getAdminConfig via import real)', async () => {
		vi.resetModules();
		vi.stubEnv('NEXT_PUBLIC_FIREBASE_PROJECT_ID', 'demo-projeto-a');
		vi.stubEnv('FIREBASE_SERVICE_ACCOUNT_JSON', JSON.stringify({ type: 'service_account', project_id: 'demo-projeto-b' }));
		vi.stubEnv('FIRESTORE_EMULATOR_HOST', '');
		vi.stubEnv('NEXT_PUBLIC_USE_EMULATOR', 'false');
		// admin.ts inicializa no import → deve lançar PROJECT_ID_MISMATCH
		await expect(import('@/lib/firebase/admin')).rejects.toThrow(/Divergência|PROJECT_ID_MISMATCH|projeto/i);
		vi.unstubAllEnvs();
		vi.resetModules();
	});
});

// ============================================================================
// 5. Ausência de configuração → erro explícito, sem fallback
// ============================================================================
describe('Ausência de configuração (sem fallback)', () => {
	it('Project id ausente no client → MISSING_PROJECT_ID', () => {
		expect(() => resolveClientConfig(env({ NEXT_PUBLIC_FIREBASE_PROJECT_ID: undefined }))).toThrow(FirebaseConfigError);
		try {
			resolveClientConfig(env({ NEXT_PUBLIC_FIREBASE_PROJECT_ID: undefined }));
		} catch (e) {
			expect((e as FirebaseConfigError).code).toBe('MISSING_PROJECT_ID');
		}
	});

	it('Produção sem credencial no admin → ADMIN_MISSING_CREDENTIALS (ADC NÃO é fallback)', () => {
		expect(() =>
			resolveAdminConfig(
				env({ FIRESTORE_EMULATOR_HOST: undefined, NEXT_PUBLIC_USE_EMULATOR: 'false' }),
			),
		).toThrow(FirebaseConfigError);
		try {
			resolveAdminConfig(env({ FIRESTORE_EMULATOR_HOST: undefined, NEXT_PUBLIC_USE_EMULATOR: 'false' }));
		} catch (e) {
			expect((e as FirebaseConfigError).code).toBe('ADMIN_MISSING_CREDENTIALS');
		}
	});

	it('Client incompleto em produção → INCOMPLETE_CLIENT_CONFIG', () => {
		expect(() =>
			resolveClientConfig(
				env({ NEXT_PUBLIC_USE_EMULATOR: 'false', NEXT_PUBLIC_FIREBASE_API_KEY: undefined }),
			),
		).toThrow(FirebaseConfigError);
	});

	it('TOKEN_SALT ausente é rejeitado', () => {
		expect(() => assertTokenSalt(env({ TOKEN_SALT: undefined }))).toThrow(FirebaseConfigError);
	});

	it('getEventIdGuard: ausente → erro; evento original → erro; demo → ok', () => {
		expect(() => getEventIdGuard(env({ NEXT_PUBLIC_EVENT_ID: undefined }))).toThrow(/EVENT_ID/);
		expect(() => getEventIdGuard(env({ NEXT_PUBLIC_EVENT_ID: 'casamento-andrey-amanda' }))).toThrow(/ORIGINAL/);
		expect(getEventIdGuard(env({}))).toBe('demo-evento-v2');
	});
});

// ============================================================================
// 6. Seed não executa fora do emulador (spawn REAL do script)
// ============================================================================
describe('scripts/emulator-seed.mjs — guardas reais via spawn', () => {
	const scriptPath = path.resolve(__dirname, '../../../scripts/emulator-seed.mjs');

	function runWithEnv(envOverrides: Record<string, string>) {
		// Ambiente mínimo hostil: sem credenciais, variáveis sob controle do teste
		const base: Record<string, string> = {
			PATH: process.env.PATH || '',
			SYSTEMROOT: process.env.SYSTEMROOT || 'C:\\Windows',
		};
		return execFileAsync(process.execPath, [scriptPath], {
			cwd: path.resolve(__dirname, '../../..'),
			timeout: 30000,
			env: { ...base, ...envOverrides } as NodeJS.ProcessEnv,
		});
	}

	it('Bloqueia sem FIRESTORE_EMULATOR_HOST (exit 1 + mensagem de bloqueio)', async () => {
		await expect(runWithEnv({ NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'demo-x' })).rejects.toMatchObject({
			stderr: expect.stringContaining('seed-BLOQUEADO'),
		});
	});

	it('Bloqueia apontando para o projeto original mesmo com emulador', async () => {
		await expect(
			runWithEnv({
				FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080',
				NEXT_PUBLIC_USE_EMULATOR: 'true',
				NEXT_PUBLIC_FIREBASE_PROJECT_ID: ORIGINAL_PROJECT,
			}),
		).rejects.toMatchObject({ stderr: expect.stringContaining('seed-BLOQUEADO') });
	});

	it('Bloqueia project id não-demo', async () => {
		await expect(
			runWithEnv({
				FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080',
				NEXT_PUBLIC_USE_EMULATOR: 'true',
				NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'qualquer-coisa',
			}),
		).rejects.toMatchObject({ stderr: expect.stringContaining('seed-BLOQUEADO') });
	});

	it('Bloqueia emulador apontando para host remoto', async () => {
		await expect(
			runWithEnv({
				FIRESTORE_EMULATOR_HOST: '10.0.0.5:8080',
				NEXT_PUBLIC_USE_EMULATOR: 'true',
				NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'demo-x',
			}),
		).rejects.toMatchObject({ stderr: expect.stringContaining('seed-BLOQUEADO') });
	});
});
