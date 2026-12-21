/**
 * Identidade do convidado — bloco 04.4 (§15)
 *
 * Reutiliza EXATAMENTE o mecanismo existente: token → hash → convite.
 * A identidade é resolvida exclusivamente no servidor; `invitationId`
 * vindo do navegador NUNCA é aceito como prova de autorização.
 * Não exige RSVP confirmado (módulo independente do RSVP).
 */

import { getEventId } from '@/lib/firebase/event-id';
import { validateInvitation } from '@/app/actions/validate-invitation.action';

export interface GuestIdentity {
	invitationId: string;
	displayName: string;
}

/**
 * Resolve a identidade a partir do token do convite (token nunca é
 * devolvido em DTOs nem registrado em logs).
 */
export async function resolveGuestIdentity(token: string): Promise<GuestIdentity> {
	const result = await validateInvitation(getEventId(), token);
	if (!result.success || !result.data) {
		throw new Error(result.error ?? 'Convite inválido.');
	}
	const { invitation } = result.data;
	return { invitationId: invitation.id, displayName: invitation.displayName };
}