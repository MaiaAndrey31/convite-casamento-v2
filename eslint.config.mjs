import { FlatCompat } from '@eslint/eslintrc';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) });

/**
 * ESLint flat config (ETAPA 03) — o projeto não tinha configuração de lint;
 * `next lint` estava interativo/quebrado. Usa eslint-config-next já instalada.
 */
const eslintConfig = [
	...compat.config({
		extends: ['next/core-web-vitals', 'next/typescript'],
	}),
	{
		ignores: [
			'node_modules/**',
			'.next/**',
			'out/**',
			'next-env.d.ts',
			'scripts/etapa02-isolamento.sh',
		],
	},
];

export default eslintConfig;
