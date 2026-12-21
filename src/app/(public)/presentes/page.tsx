import { Suspense } from 'react';
import type { Metadata } from 'next';
import { getActiveEvent } from '@/lib/repositories/event.repository';
import { GiftCatalogSection } from '@/components/wedding/GiftCatalogSection';

export const metadata: Metadata = {
	title: 'Lista de Presentes | Andrey & Amanda',
	description: 'Presentes sugeridos para o casamento de Andrey e Amanda.',
};

export default async function PublicGiftsPage({
	searchParams,
}: {
	searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
	const event = await getActiveEvent();
	const params = await searchParams;

	if (!event) {
		return (
			<main className="bg-[#FFFBF5] px-5 py-24 text-center">
				<h1 className="font-serif text-3xl text-[#17231D]">Lista de presentes</h1>
				<p className="mt-4 text-sm text-[#6B6257]">O convite ainda está sendo preparado. Volte em breve.</p>
			</main>
		);
	}

	return (
		<main>
			<Suspense fallback={<div className="bg-[#FFFBF5] px-5 py-24 text-center text-sm text-[#6B6257]">Carregando presentes…</div>}>
				<GiftCatalogSection eventId={event.id} searchParams={params} variant="page" />
			</Suspense>
		</main>
	);
}
