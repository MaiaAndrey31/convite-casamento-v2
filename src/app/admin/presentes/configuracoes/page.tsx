import { redirect } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { getAdminSession } from '@/lib/auth/admin-session';
import { getEventId } from '@/lib/firebase/event-id';
import { getGiftRegistrySettings } from '@/lib/repositories/gift-settings.repository';
import { GiftRegistrySettingsClient } from '@/components/admin/gifts/GiftRegistrySettingsClient';

/**
 * Configurações da Lista de Presentes (/admin/presentes/configuracoes)
 *
 * 1 consulta (documento do evento via repositório de settings). A tela
 * edita o bloco giftRegistry inteiro; habilitar é decisão explícita.
 */
export default async function AdminGiftSettingsPage() {
	const session = await getAdminSession();
	if (!session) redirect('/admin/login');

	const settings = await getGiftRegistrySettings(getEventId());

	return (
		<div className="space-y-space-xl">
			<div>
				<Link href="/admin/presentes" className="inline-flex items-center gap-1 text-body-sm text-on-surface-variant transition-colors hover:text-primary">
					<ArrowLeft size={14} /> Voltar à lista
				</Link>
				<h1 className="mt-2 text-headline-lg-mobile text-primary md:text-headline-lg">Configurações da lista</h1>
				<p className="mt-space-xs text-body-md text-on-surface-variant">
					Controles da Lista de Presentes. Nada aqui afeta dados de reservas ou compras existentes.
				</p>
			</div>
			<GiftRegistrySettingsClient settings={settings} />
		</div>
	);
}