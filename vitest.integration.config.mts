import { defineConfig } from 'vitest/config';
import path from 'path';

/**
 * Configuração de testes de INTEGRAÇÃO (ETAPA 04) — exige o Firebase
 * Emulator Suite local rodando (demo-convite-casamento-v2).
 * Execução: npm run test:integration (após npm run emulator:start/seed).
 * Ambiente espelha .env.local (valores fictícios do emulador).
 */
export default defineConfig({
	test: {
		environment: 'node',
		include: ['src/**/*.integration.test.ts'],
		env: {
			NEXT_PUBLIC_USE_EMULATOR: 'true',
			NEXT_PUBLIC_FIREBASE_PROJECT_ID: 'demo-convite-casamento-v2',
			NEXT_PUBLIC_FIREBASE_API_KEY: 'demo-api-key-nao-real',
			NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: 'demo-convite-casamento-v2.firebaseapp.com',
			NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: 'demo-convite-casamento-v2.appspot.com',
			NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: '000000000000',
			NEXT_PUBLIC_FIREBASE_APP_ID: '1:000000000000:web:demo0000000000000000',
			NEXT_PUBLIC_EVENT_ID: 'demo-evento-v2',
			FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080',
			FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
			FIREBASE_STORAGE_EMULATOR_HOST: '127.0.0.1:9199',
			TOKEN_SALT: 'test-only-salt-ficticio',
			INVITATION_ENCRYPTION_KEY: '0'.repeat(64),
		},
		testTimeout: 60000,
		hookTimeout: 60000,
		fileParallelism: false,
	},
	resolve: {
		alias: {
			'@': path.resolve(__dirname, './src'),
			// Em testes Node não há Server Components: neutraliza o guard.
			'server-only': path.resolve(__dirname, './vitest-stubs/empty-server-only.js'),
		},
	},
});