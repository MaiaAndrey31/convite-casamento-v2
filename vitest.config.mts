import { defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
	test: {
		environment: 'node',
		// Ambiente de TESTE exclusivo (ETAPA 03): identifica o evento demo local.
		// Os testes de isolamento (src/lib/firebase/env.test.ts) injetam env
		// explicitamente ou usam vi.stubEnv, então isto não enfraquece nada.
		env: {
			NEXT_PUBLIC_EVENT_ID: 'demo-evento-v2',
			TOKEN_SALT: 'test-only-salt-ficticio',
			INVITATION_ENCRYPTION_KEY: '0'.repeat(64),
		},
		// Importações dinâmicas com mocks são sensíveis à contenção de CPU.
		testTimeout: 20000,
		maxWorkers: 4,
		minWorkers: 1,
		globals: true,
		include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
		exclude: ['node_modules/**', '.next/**', 'src/**/*.integration.test.ts'],
	},
	resolve: {
		alias: {
			'@': path.resolve(__dirname, './src'),
		},
	},
});