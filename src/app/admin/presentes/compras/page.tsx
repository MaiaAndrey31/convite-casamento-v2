import { redirect } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { getAdminSession } from '@/lib/auth/admin-session';
import { getEventId } from '@/lib/firebase/event-id';
import { listEventPurchases } from '@/lib/repositories/gift-event.repository';
import { listGiftsAdmin } from '@/lib/repositories/gift-catalog.repository';
import { listGuests } from '@/lib/repositories/guest.repository';
import { toPurchaseRow } from '@/lib/gifts/admin-ops-dto';
import { PurchasesReviewClient } from '@/components/admin/gifts/PurchasesReviewClient';

/**
 * Compras declaradas (/admin/presentes/compras) — ETAPA 06.5
 *
 * Todas as declarações do evento (inclui reconhecidas/recebidas/
 * canceladas). Ações seguem a máquina de estados.
 */
export default async function AdminPurchasesPage() {
	const session = await getAdminSession();
	if (!session) redirect('/admin/login');

	const eventId = getEventId();
	const [purchases, gifts, guestsRes] = await Promise.all([
		listEventPurchases(eventId),
		listGiftsAdmin(eventId),
		listGuests(eventId, {}),
	]);
	const rows = purchases.map((p) => toPurchaseRow(p, gifts, guestsRes.guests));

	return (
		<div className="space-y-space-xl">
			<div>
				<Link href="/admin/presentes" className="inline-flex items-center gap-1 text-body-sm text-on-surface-variant transition-colors hover:text-primary">
					<ArrowLeft size={14} /> Voltar à lista
				</Link>
				<h1 className="mt-2 text-headline-lg-mobile text-primary md:text-headline-lg">Compras</h1>
				<p className="mt-space-xs text-body-md text-on-surface-variant">
					Declarações dos convidados. Reconhecer, marcar recebida ou cancelar — cada transição é validada e auditada.
				</p>
			</div>
			<PurchasesReviewClient rows={rows} mode="all" />
		</div>
	);
}