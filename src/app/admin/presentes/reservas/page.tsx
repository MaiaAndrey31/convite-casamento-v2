import { redirect } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { getAdminSession } from '@/lib/auth/admin-session';
import { getEventId } from '@/lib/firebase/event-id';
import { listEventReservations } from '@/lib/repositories/gift-event.repository';
import { listGiftsAdmin } from '@/lib/repositories/gift-catalog.repository';
import { listGuests } from '@/lib/repositories/guest.repository';
import { ReservationsClient, type ReservationRow } from '@/components/admin/gifts/ReservationsClient';

/**
 * Reservas (/admin/presentes/reservas) — ETAPA 06.5
 *
 * 3 consultas (reservas, presentes, convidados) + agregação em memória.
 * Reconciliação de expiradas é ação explícita (leitura nunca escreve).
 */
export default async function AdminReservationsPage() {
	const session = await getAdminSession();
	if (!session) redirect('/admin/login');

	const eventId = getEventId();
	const [reservations, gifts, guestsRes] = await Promise.all([
		listEventReservations(eventId),
		listGiftsAdmin(eventId),
		listGuests(eventId, {}),
	]);
	const giftTitle = new Map(gifts.map((g) => [g.id, g.title] as const));
	const guestName = new Map(
		guestsRes.guests
			.filter((g) => typeof g.invitationId === 'string' && g.invitationId !== '')
			.map((g) => [g.invitationId as string, g.fullName] as const),
	);

	// Mais recentes primeiro (decisão de apresentação; ordenação em memória).
	const rows: ReservationRow[] = reservations
		.slice()
		.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
		.map((r) => ({
			id: r.id,
			giftId: r.giftId,
			giftTitle: giftTitle.get(r.giftId) ?? r.giftId,
			guestName: guestName.get(r.invitationId) ?? '',
			quantity: r.quantity,
			status: r.status,
			expiresAt: r.expiresAt.toISOString(),
			createdAt: r.createdAt.toISOString(),
		}));

	return (
		<div className="space-y-space-xl">
			<div>
				<Link href="/admin/presentes" className="inline-flex items-center gap-1 text-body-sm text-on-surface-variant transition-colors hover:text-primary">
					<ArrowLeft size={14} /> Voltar à lista
				</Link>
				<h1 className="mt-2 text-headline-lg-mobile text-primary md:text-headline-lg">Reservas</h1>
				<p className="mt-space-xs text-body-md text-on-surface-variant">
					Reservas seguram unidades por tempo limitado. A reconciliação registra expirações de forma explícita e auditada.
				</p>
			</div>
			<ReservationsClient rows={rows} />
		</div>
	);
}