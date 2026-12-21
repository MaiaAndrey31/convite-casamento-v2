import { redirect } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { getAdminSession } from '@/lib/auth/admin-session';
import { getEventId } from '@/lib/firebase/event-id';
import { listCategories } from '@/lib/repositories/gift-category.repository';
import { listGiftsAdmin } from '@/lib/repositories/gift-catalog.repository';
import { CategoriesClient, type CategoryRow } from '@/components/admin/gifts/CategoriesClient';

/**
 * Categorias de Presentes (/admin/presentes/categorias) — ETAPA 06.4
 *
 * 2 consultas (categorias + presentes para contagem de vínculos).
 * Sem exclusão definitiva: desativar é a operação reversível.
 */
export default async function AdminGiftCategoriesPage() {
	const session = await getAdminSession();
	if (!session) {
		redirect('/admin/login');
	}

	const eventId = getEventId();
	const [categories, gifts] = await Promise.all([listCategories(eventId), listGiftsAdmin(eventId)]);
	const giftCount = new Map<string, number>();
	for (const gift of gifts) {
		giftCount.set(gift.categoryId, (giftCount.get(gift.categoryId) ?? 0) + 1);
	}

	const rows: CategoryRow[] = categories.map((c) => ({
		id: c.id,
		name: c.name,
		slug: c.slug,
		description: c.description ?? '',
		icon: c.icon ?? '',
		sortOrder: c.sortOrder,
		active: c.active,
		giftCount: giftCount.get(c.id) ?? 0,
	}));

	return (
		<div className="space-y-space-xl">
			<div>
				<Link href="/admin/presentes" className="inline-flex items-center gap-1 text-body-sm text-on-surface-variant transition-colors hover:text-primary">
					<ArrowLeft size={14} /> Voltar à lista
				</Link>
				<h1 className="mt-2 text-headline-lg-mobile text-primary md:text-headline-lg">Categorias</h1>
				<p className="mt-space-xs text-body-md text-on-surface-variant">
					Organizam a lista de presentes. Desativar não apaga: presentes já vinculados continuam intactos.
				</p>
			</div>
			<CategoriesClient categories={rows} />
		</div>
	);
}