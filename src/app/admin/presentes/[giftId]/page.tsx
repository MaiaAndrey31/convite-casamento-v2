import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { getAdminSession } from '@/lib/auth/admin-session';
import { getEventId } from '@/lib/firebase/event-id';
import { getGift } from '@/lib/repositories/gift-catalog.repository';
import { listCategories } from '@/lib/repositories/gift-category.repository';
import { GiftEditClient, type GiftEditData } from '@/components/admin/gifts/GiftEditClient';

/**
 * Editar Presente (/admin/presentes/[giftId]) — ETAPA 06.3
 *
 * Server Component: 2 consultas (presente + categorias). Dados do
 * presente convertidos para DTO serializável (datas → ISO).
 */
export default async function AdminEditGiftPage({ params }: { params: Promise<{ giftId: string }> }) {
	const session = await getAdminSession();
	if (!session) {
		redirect('/admin/login');
	}

	const { giftId } = await params;
	const eventId = getEventId();
	const [gift, categories] = await Promise.all([getGift(eventId, giftId), listCategories(eventId)]);
	if (!gift) {
		notFound();
	}

	const editData: GiftEditData = {
		giftId: gift.id,
		title: gift.title,
		description: gift.description ?? null,
		productUrl: gift.productUrl,
		imageUrl: gift.imageUrl ?? null,
		storeName: gift.storeName,
		categoryId: gift.categoryId,
		estimatedPriceInCents: gift.estimatedPriceInCents ?? null,
		desiredQuantity: gift.desiredQuantity,
		featured: gift.featured,
		sortOrder: gift.sortOrder,
		publicationStatus: gift.publicationStatus,
		metadataFetchedAt: gift.metadataFetchedAt ? gift.metadataFetchedAt.toISOString() : null,
		metadataFieldOrigins: gift.metadataFieldOrigins,
	};

	return (
		<div className="space-y-space-xl">
			<div>
				<Link href="/admin/presentes" className="inline-flex items-center gap-1 text-body-sm text-on-surface-variant transition-colors hover:text-primary">
					<ArrowLeft size={14} /> Voltar à lista
				</Link>
				<h1 className="mt-2 text-headline-lg-mobile text-primary md:text-headline-lg">Editar presente</h1>
				<p className="mt-space-xs text-body-md text-on-surface-variant">{gift.title}</p>
			</div>
			<GiftEditClient gift={editData} categories={categories} />
		</div>
	);
}