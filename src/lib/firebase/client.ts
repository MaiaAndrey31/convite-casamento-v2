/**
 * Firebase Client SDK — Configuração para uso no navegador
 *
 * IMPORTANTE: Nunca importe este módulo em Server Components ou Route Handlers.
 * Use `admin.ts` para operações server-side.
 *
 * ETAPA 03: a configuração passa por `env.ts` (validação centralizada).
 * - Projeto original (casamento-2d790) é rejeitado com erro explícito.
 * - Sem configuração completa não há fallback: a inicialização falha de forma
 *   segura e visível.
 * - Em desenvolvimento local, aponte para o Emulator Suite via
 *   NEXT_PUBLIC_USE_EMULATOR=true + project id "demo-*".
 */

import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, type Auth } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator, type Firestore } from 'firebase/firestore';
import { getStorage, connectStorageEmulator, type FirebaseStorage } from 'firebase/storage';

import { resolveClientConfig, snapshotEnv } from '@/lib/firebase/env';

// Validação centralizada: lança FirebaseConfigError se a configuração for
// ausente, divergente ou apontar para o projeto original.
// ATENÇÃO: as variáveis NEXT_PUBLIC_* são lidas AQUI (expressões literais
// process.env.NEXT_PUBLIC_*) para que o bundler as inline no bundle do
// navegador — snapshotEnv() genérico não seria inlinado.
const config = resolveClientConfig(
	snapshotEnv({
		NEXT_PUBLIC_USE_EMULATOR: process.env.NEXT_PUBLIC_USE_EMULATOR,
		NEXT_PUBLIC_FIREBASE_PROJECT_ID: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
		NEXT_PUBLIC_FIREBASE_API_KEY: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
		NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
		NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
		NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
		NEXT_PUBLIC_FIREBASE_APP_ID: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
	}),
);

const firebaseConfig = {
	apiKey: config.apiKey,
	authDomain: config.authDomain,
	projectId: config.projectId,
	storageBucket: config.storageBucket,
	messagingSenderId: config.messagingSenderId,
	appId: config.appId,
};

// Singleton pattern para evitar múltiplas instâncias em hot-reload
let app: FirebaseApp;
let auth: Auth;
let db: Firestore;
let storage: FirebaseStorage;

if (!getApps().length) {
	app = initializeApp(firebaseConfig);
	auth = getAuth(app);
	db = getFirestore(app);
	storage = getStorage(app);

	// Conexão aos emuladores (somente no modo emulator; portas do firebase.json)
	if (config.mode === 'emulator') {
		try {
			connectAuthEmulator(auth, 'http://localhost:9099');
			connectFirestoreEmulator(db, 'localhost', 8080);
			connectStorageEmulator(storage, 'localhost', 9199);
			console.log('[Firebase] Conectado ao Emulator Suite local');
		} catch (e) {
			console.warn('[Firebase] Falha ao conectar ao Emulator Suite:', e);
		}
	}
} else {
	app = getApps()[0];
	auth = getAuth(app);
	db = getFirestore(app);
	storage = getStorage(app);
}

export { app, auth, db, storage };
