import { redirect } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { getAdminSession } from '@/lib/auth/admin-session';
import { getEventId } from '@/lib/firebase/event-id';
import { listCategories } from '@/lib/repositories/gift-category.repository';
import { GiftCreateClient } from '@/components/admin/gifts/GiftCreateClient';

/**
 * Novo Presente (/admin/presentes/novo) — ETAPA 06.3
 *
 * Server Component: sessão + categorias (1 consulta). O formulário é
 * cliente (GiftCreateClient) e fala com as Server Actions de criação.
 */
export default async function AdminNewGiftPage() {
	const session = await getAdminSession();
	if (!session) {
		redirect('/admin/login');
	}

	const eventId = getEventId();
	const categories = await listCategories(eventId);

	return (
		<div className="space-y-space-xl">
			<div>
				<Link href="/admin/presentes" className="inline-flex items-center gap-1 text-body-sm text-on-surface-variant transition-colors hover:text-primary">
					<ArrowLeft size={14} /> Voltar à lista
				</Link>
				<h1 className="mt-2 text-headline-lg-mobile text-primary md:text-headline-lg">Novo presente</h1>
				<p className="mt-space-xs text-body-md text-on-surface-variant">
					Importe por link ou cadastre manualmente. Nada é publicado sem sua confirmação.
				</p>
			</div>
			<GiftCreateClient categories={categories} />
		</div>
	);
}