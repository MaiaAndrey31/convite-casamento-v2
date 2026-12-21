/**
 * Configuração Centralizada e Validada do Firebase (ETAPA 03)
 *
 * Fonte única de verdade para TODAS as inicializações de SDK (client e admin).
 * Regras de segurança:
 *  - O projeto original (`casamento-2d790`) é REJEITADO em qualquer contexto.
 *  - Sem fallback silencioso: configuração ausente/inválida = erro explícito.
 *  - Desenvolvimento local exige modo emulator com project id `demo-*` e
 *    nenhuma credencial real.
 *  - Produção exige configuração completa e validada; credenciais herdadas
 *    (service accounts do projeto original) são rejeitadas.
 *
 * Este módulo é isomórfico (client + server) e não importa nenhum SDK.
 */

/** Identificadores de projeto FORBIDOS (infraestrutura original — nunca usar). */
export const FORBIDDEN_PROJECT_IDS: readonly string[] = ['casamento-2d790'];

/** Prefixo obrigatório para project ids locais do Emulator Suite. */
export const DEMO_PROJECT_PREFIX = 'demo-';

export type FirebaseMode = 'emulator' | 'production';

export interface FirebaseEnvSnapshot {
	projectId: string;
	useEmulator: boolean;
	eventId?: string;
	firestoreEmulatorHost?: string;
	authEmulatorHost?: string;
	serviceAccountJson?: string;
	googleCredentialsPath?: string;
	tokenSalt?: string;
	// Client SDK (públicos)
	apiKey?: string;
	authDomain?: string;
	storageBucket?: string;
	messagingSenderId?: string;
	appId?: string;
	// Servidor
	serviceUrl?: string;
}

export class FirebaseConfigError extends Error {
	readonly code: string;
	constructor(code: string, message: string) {
		super(message);
		this.name = 'FirebaseConfigError';
		this.code = code;
	}
}

/**
 * Captura um snapshot do ambiente (parameterizado para testes).
 * Aceita `process.env` por padrão; testes injetam objetos parciais.
 */
export function snapshotEnv(env: Partial<NodeJS.ProcessEnv> = process.env): FirebaseEnvSnapshot {
	return {
		projectId: env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? '',
		useEmulator: env.NEXT_PUBLIC_USE_EMULATOR === 'true',
		eventId: env.NEXT_PUBLIC_EVENT_ID,
		firestoreEmulatorHost: env.FIRESTORE_EMULATOR_HOST,
		authEmulatorHost: env.FIREBASE_AUTH_EMULATOR_HOST,
		serviceAccountJson: env.FIREBASE_SERVICE_ACCOUNT_JSON,
		googleCredentialsPath: env.GOOGLE_APPLICATION_CREDENTIALS,
		tokenSalt: env.TOKEN_SALT,
		apiKey: env.NEXT_PUBLIC_FIREBASE_API_KEY,
		authDomain: env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
		storageBucket: env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
		messagingSenderId: env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
		appId: env.NEXT_PUBLIC_FIREBASE_APP_ID,
		serviceUrl: env.NEXT_PUBLIC_SITE_URL,
	};
}

/** Rejeita qualquer referência ao identificador do projeto original. */
export function assertNoForbiddenProjectId(projectId: string, context: string): void {
	if (FORBIDDEN_PROJECT_IDS.includes(projectId)) {
		throw new FirebaseConfigError(
			'FORBIDDEN_PROJECT',
			`[${context}] O projeto Firebase "${projectId}" é a infraestrutura ORIGINAL e é proibido ` +
				'nesta cópia. Use o Emulator Suite local (project id "demo-*") ou um projeto novo autorizado.',
		);
	}
}

/**
 * Detecta credenciais herdadas: service account JSON/caminho cujo conteúdo
 * (ou nome de arquivo) mencione o projeto original. Nunca imprime o conteúdo.
 */
export function assertNoInheritedCredentials(env: FirebaseEnvSnapshot, context: string): void {
	const leaks: string[] = [];
	if (env.serviceAccountJson && FORBIDDEN_PROJECT_IDS.some((id) => env.serviceAccountJson!.includes(id))) {
		leaks.push('FIREBASE_SERVICE_ACCOUNT_JSON');
	}
	if (env.googleCredentialsPath && FORBIDDEN_PROJECT_IDS.some((id) => env.googleCredentialsPath!.includes(id))) {
		leaks.push('GOOGLE_APPLICATION_CREDENTIALS');
	}
	if (leaks.length > 0) {
		throw new FirebaseConfigError(
			'INHERITED_CREDENTIALS',
			`[${context}] Credenciais do projeto original detectadas em: ${leaks.join(', ')}. ` +
				'Essas credenciais foram isoladas na ETAPA 02 e não podem ser usadas aqui.',
		);
	}
}

/**
 * Valida a configuração para o CLIENT SDK (navegador).
 * Lança FirebaseConfigError em qualquer configuração inválida — sem fallback.
 */
export function resolveClientConfig(env: FirebaseEnvSnapshot = snapshotEnv()): FirebaseEnvSnapshot & { mode: FirebaseMode } {
	const ctx = 'client-sdk';
	const { projectId } = env;

	if (!projectId) {
		throw new FirebaseConfigError(
			'MISSING_PROJECT_ID',
			`[${ctx}] NEXT_PUBLIC_FIREBASE_PROJECT_ID ausente. Configure o ambiente (ver docs/development/local-environment.md). ` +
				'Não há fallback seguro: a aplicação não deve assumir nenhum projeto por padrão.',
		);
	}
	assertNoForbiddenProjectId(projectId, ctx);
	assertNoInheritedCredentials(env, ctx);

	if (env.useEmulator) {
		if (!projectId.startsWith(DEMO_PROJECT_PREFIX)) {
			throw new FirebaseConfigError(
				'EMULATOR_REQUIRES_DEMO_PROJECT',
				`[${ctx}] NEXT_PUBLIC_USE_EMULATOR=true exige project id com prefixo "${DEMO_PROJECT_PREFIX}" ` +
					`(recebido: "${projectId}"). Emuladores só devem ser usados com projeto local demo.`,
			);
		}
		if (env.serviceAccountJson || env.googleCredentialsPath) {
			throw new FirebaseConfigError(
				'EMULATOR_WITH_REAL_CREDENTIALS',
				`[${ctx}] Modo emulator exige ausência de credenciais reais ` +
					'(FIREBASE_SERVICE_ACCOUNT_JSON / GOOGLE_APPLICATION_CREDENTIALS).',
			);
		}
		return { ...env, mode: 'emulator' };
	}

	// Produção: configuração client completa obrigatória.
	const required: Array<keyof FirebaseEnvSnapshot> = [
		'apiKey',
		'authDomain',
		'storageBucket',
		'messagingSenderId',
		'appId',
	];
	const missing = required.filter((k) => !env[k]);
	if (missing.length > 0) {
		throw new FirebaseConfigError(
			'INCOMPLETE_CLIENT_CONFIG',
			`[${ctx}] Configuração do Client SDK incompleta: faltam ${missing.join(', ')}. ` +
				'Sem configuração completa a app não inicializa (comportamento proposital).',
		);
	}
	return { ...env, mode: 'production' };
}

/**
 * Valida a configuração para o ADMIN SDK (servidor).
 * Regras:
 *  - Com FIRESTORE_EMULATOR_HOST definido → modo emulator: exige project demo-*,
 *    sem credencial real (o Admin SDK usa o emulador automaticamente).
 *  - Sem emulador → exige credencial explícita (service account). NÃO há
 *    fallback para Application Default Credentials: ADC poderia apontar para
 *    qualquer projeto da máquina e é justamente o risco que esta etapa elimina.
 */
export function resolveAdminConfig(
	env: FirebaseEnvSnapshot = snapshotEnv(),
): FirebaseEnvSnapshot & { mode: FirebaseMode; useEmulatorAdmin: boolean } {
	const ctx = 'admin-sdk';
	const { projectId } = env;

	if (!projectId) {
		throw new FirebaseConfigError(
			'MISSING_PROJECT_ID',
			`[${ctx}] NEXT_PUBLIC_FIREBASE_PROJECT_ID ausente — Admin SDK não inicializa sem projeto explícito.`,
		);
	}
	assertNoForbiddenProjectId(projectId, ctx);
	assertNoInheritedCredentials(env, ctx);

	const emulatorAdmin = Boolean(env.firestoreEmulatorHost);

	if (env.useEmulator || emulatorAdmin) {
		if (!projectId.startsWith(DEMO_PROJECT_PREFIX)) {
			throw new FirebaseConfigError(
				'ADMIN_EMULATOR_REQUIRES_DEMO_PROJECT',
				`[${ctx}] Admin em modo emulator exige project id "${DEMO_PROJECT_PREFIX}*" (recebido: "${projectId}").`,
			);
		}
		if (env.serviceAccountJson || env.googleCredentialsPath) {
			throw new FirebaseConfigError(
				'ADMIN_EMULATOR_WITH_REAL_CREDENTIALS',
				`[${ctx}] Admin em modo emulator não deve ter credenciais reais configuradas.`,
			);
		}
		return { ...env, mode: 'emulator', useEmulatorAdmin: true };
	}

	// Produção: credencial explícita obrigatória (sem ADC).
	if (!env.serviceAccountJson && !env.googleCredentialsPath) {
		throw new FirebaseConfigError(
			'ADMIN_MISSING_CREDENTIALS',
			`[${ctx}] Admin SDK sem credencial explícita. Configure FIREBASE_SERVICE_ACCOUNT_JSON ou ` +
				'GOOGLE_APPLICATION_CREDENTIALS (apenas com projeto NOVO autorizado) ou ative o modo emulator. ' +
				'Application Default Credentials NÃO são aceitas como fallback.',
		);
	}

	return { ...env, mode: 'production', useEmulatorAdmin: false };
}

export const FORBIDDEN_EVENT_ID = 'casamento-andrey-amanda';

/**
 * Validador do identificador do evento (usado por event-id.ts e testes).
 * - Ausente → erro explícito (sem fallback para o evento de produção).
 * - Evento original → rejeitado.
 */
export function getEventIdGuard(env: FirebaseEnvSnapshot = snapshotEnv()): string {
	const eventId = env.eventId?.trim() || '';
	if (!eventId) {
		throw new FirebaseConfigError(
			'MISSING_EVENT_ID',
			'[app] NEXT_PUBLIC_EVENT_ID ausente. Defina o identificador do evento no ambiente atual ' +
				'(desenvolvimento local: use o evento do seed, ex. "demo-evento-v2"). Sem fallback.',
		);
	}
	if (eventId === FORBIDDEN_EVENT_ID) {
		throw new FirebaseConfigError(
			'FORBIDDEN_EVENT_ID',
			`[app] O evento "${eventId}" pertence à infraestrutura ORIGINAL e é proibido nesta cópia.`,
		);
	}
	return eventId;
}

/**
 * Indica se há um backend Admin SDK configurado de forma válida:
 * emulador local (FIRESTORE_EMULATOR_HOST) OU credencial explícita.
 * As guards por-action usam isto para falhar de forma explícita quando o
 * backend não está configurado, sem exigir credencial de produção em dev.
 */
export function hasServerBackendConfigured(env: FirebaseEnvSnapshot = snapshotEnv()): boolean {
	return Boolean(
		env.firestoreEmulatorHost ||
		env.serviceAccountJson ||
		env.googleCredentialsPath ||
		env.authEmulatorHost,
	);
}

/**
 * TOKEN_SALT é obrigatório em qualquer modo (hash de tokens de convite).
 * Ausente = erro explícito, nunca hash com sal vazio.
 */
export function assertTokenSalt(env: FirebaseEnvSnapshot = snapshotEnv()): void {
	if (!env.tokenSalt) {
		throw new FirebaseConfigError(
			'MISSING_TOKEN_SALT',
			'[app] TOKEN_SALT ausente. Gere um valor aleatório forte para o ambiente atual ' +
				'(nunca reutilizar o sal do projeto original).',
		);
	}
}
