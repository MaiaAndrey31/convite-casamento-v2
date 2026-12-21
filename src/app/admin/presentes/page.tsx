import { redirect } from 'next/navigation';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { getAdminSession } from '@/lib/auth/admin-session';
import { getEventId } from '@/lib/firebase/event-id';
import { listGiftsAdmin } from '@/lib/repositories/gift-catalog.repository';
import { listEventReservations, listEventPurchases } from '@/lib/repositories/gift-event.repository';
import { listCategories } from '@/lib/repositories/gift-category.repository';
import { buildGiftsOverview } from '@/lib/gifts/admin-metrics';
import { toGiftRowDTO } from '@/lib/gifts/admin-dto';
import { GiftMetricsCards } from '@/components/admin/gifts/GiftMetricsCards';
import { GiftsListClient } from '@/components/admin/gifts/GiftsListClient';
import { getGiftRegistrySettings } from '@/lib/repositories/gift-settings.repository';

/**
 * Lista de Presentes — Dashboard + Listagem (/admin/presentes)
 *
 * Uma consulta por coleção (presentes, reservas, compras, categorias);
 * agregação pura em buildGiftsOverview (fonte única de disponibilidade).
 * Requer sessão administrativa (validador de check-in NÃO passa).
 */
export default async function AdminGiftsPage() {
	const session = await getAdminSession();
	if (!session) {
		redirect('/admin/login');
	}

	const eventId = getEventId();
	const [gifts, reservations, purchases, categories, settingsRaw] = await Promise.all([
		listGiftsAdmin(eventId),
		listEventReservations(eventId),
		listEventPurchases(eventId),
		listCategories(eventId),
		getGiftRegistrySettings(eventId),
	]);
	const now = new Date();
	const overview = buildGiftsOverview(gifts, reservations, purchases, now);
	const categoryName = new Map(categories.map((c) => [c.id, c.name]));
	const rows = overview.rows.map((r) => toGiftRowDTO(r, categoryName.get(r.gift.categoryId) ?? 'Sem categoria'));

	return (
		<div className="space-y-space-xl">
			{/* Header */}
			<div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
				<div>
					<h1 className="text-headline-lg-mobile text-primary md:text-headline-lg">Lista de Presentes</h1>
					<p className="mt-space-xs text-body-md text-on-surface-variant">
						{settingsRaw.enabled
							? 'Lista habilitada — a página pública será criada na próxima etapa.'
							: 'Lista desabilitada para os convidados — o catálogo pode ser preparado à vontade.'}
					</p>
				</div>
				<Link
					href="/admin/presentes/novo"
					className="inline-flex items-center justify-center gap-2 rounded-md bg-primary-container px-6 py-3 text-label-md uppercase tracking-widest text-tertiary-fixed shadow-md transition-all hover:bg-secondary hover:shadow-lg focus:outline-none focus:ring-2 focus:ring-tertiary-fixed-dim focus:ring-offset-2"
				>
					<Plus size={16} /> Novo presente
				</Link>
			</div>

			<GiftMetricsCards overview={overview} />

			{/* Listagem */}
			<div className="space-y-space-lg">
				<h2 className="text-headline-sm text-primary">Presentes</h2>
				<GiftsListClient rows={rows} categories={categories.map((c) => c.name)} totalCount={rows.length} />
			</div>
		</div>
	);
}