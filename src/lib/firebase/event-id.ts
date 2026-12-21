/**
 * Identificador do Evento — fonte única (ETAPA 03)
 *
 * Antes, ~30 arquivos usavam fallback silencioso com o identificador do evento
 * de PRODUÇÃO embutido no código. Agora o identificador é obrigatoriamente
 * explícito e validado por `getEventIdGuard` (src/lib/firebase/env.ts):
 *  - Ausente → erro explícito (sem fallback).
 *  - Igual ao evento de produção original → rejeitado.
 * Este módulo é apenas um ponto de import estável; a lógica vive em env.ts
 * (testável em src/lib/firebase/env.test.ts).
 */

export { FORBIDDEN_EVENT_ID, getEventIdGuard } from '@/lib/firebase/env';

import { getEventIdGuard } from '@/lib/firebase/env';

/** Obtém o identificador do evento do ambiente atual, validado. */
export function getEventId(): string {
	return getEventIdGuard();
}
