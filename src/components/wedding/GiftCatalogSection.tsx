import { getPublicGiftCatalog } from '@/lib/repositories/public-gifts.repository';
import { parsePublicGiftQuery } from '@/lib/gifts/public-query';
import { GiftCatalogClient } from './GiftCatalogClient';

interface Props {
	eventId: string;
	searchParams?: Record<string, string | string[] | undefined>;
	variant?: 'home' | 'page';
}

/**
 * Seção pública de presentes (ETAPA 07.3/07.4).
 * Server Component: busca o catálogo já filtrado por publicação e
 * disponibilidade; o cliente só refina busca/categoria/ordenação.
 * Sem `enabled` não renderiza nada na home (preserva o convite atual).
 */
export async function GiftCatalogSection({ eventId, searchParams, variant = 'home' }: Props) {
	const catalog = await getPublicGiftCatalog(eventId);
	const query = parsePublicGiftQuery(searchParams ?? {});

	if (!catalog.enabled) {
		if (variant === 'page') {
			return (
				<section id="presentes" className="bg-[#FFFBF5] px-5 py-16 md:py-24">
					<div className="mx-auto max-w-3xl text-center">
						<p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-[#8A6A2F]">Lista de presentes</p>
						<h1 className="mt-4 font-serif text-3xl text-[#17231D] md:text-4xl">Em breve</h1>
						<p className="mt-4 text-sm leading-7 text-[#6B6257]">
							Estamos preparando a lista de presentes com muito carinho. Volte em breve para escolher um mimo para nós.
						</p>
					</div>
				</section>
			);
		}
		return null;
	}

	const hasGifts = catalog.gifts.length > 0;
	const heading = catalog.title || 'Lista de Presentes';
	const description = catalog.description || 'Sua presença é o maior presente. Se quiser nos mimar, escolhemos algumas sugestões com carinho.';

	return (
		<section id="presentes" aria-labelledby="gifts-heading" className="bg-[#FFFBF5] px-5 py-16 md:py-24 lg:px-8">
			<div className="mx-auto max-w-6xl">
				<header className="mx-auto mb-10 max-w-2xl text-center" data-gifts-title>
					<p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-[#8A6A2F]">Para celebrar conosco</p>
					<h2 id="gifts-heading" className="mt-4 font-serif text-3xl leading-tight text-[#17231D] md:text-4xl">
						{heading}
					</h2>
					<p className="mt-4 text-sm leading-7 text-[#6B6257] md:text-base">{description}</p>
				</header>

				{!hasGifts ? (
					<div className="mx-auto max-w-xl rounded-2xl border border-dashed border-[#D6C9A8] bg-white/70 px-6 py-12 text-center">
						<p className="font-serif text-xl text-[#17231D]">Nenhum presente publicado no momento.</p>
						<p className="mt-3 text-sm leading-6 text-[#6B6257]">
							Estamos organizando a lista. Sua presença já é o maior presente — obrigado por fazer parte da nossa história.
						</p>
					</div>
				) : (
					<>
						{catalog.deliveryInstructions && (
							<aside aria-label="Instruções de entrega" className="mx-auto mb-8 max-w-2xl rounded-2xl border border-[#D6A45B]/40 bg-[#FFF6E3] px-5 py-4 text-center">
								<p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#7A5A1E]">Como entregar</p>
								<p className="mt-2 text-sm leading-6 text-[#5C4A22]">{catalog.deliveryInstructions}</p>
							</aside>
						)}
						<GiftCatalogClient
							gifts={catalog.gifts}
							categories={catalog.categories}
							initialQuery={{
								search: query.search,
								category: query.category,
								onlyAvailable: query.onlyAvailable,
								onlyFeatured: query.onlyFeatured,
								sort: query.sort,
								page: query.page,
							}}
						/>
					</>
				)}
			</div>
		</section>
	);
}
