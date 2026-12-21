'use client';

import { useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Search, Gift as GiftIcon, PackageSearch } from 'lucide-react';
import { GiftCard } from './GiftCard';
import {
	filterPublicGifts,
	sortPublicGifts,
	paginatePublicGifts,
	DEFAULT_PUBLIC_FILTERS,
	type PublicCatalogFilters,
	type PublicSortKey,
} from '@/lib/gifts/public-catalog';
import type { PublicGiftDTO } from '@/lib/gifts/public-dto';
import type { PublicCatalogCategory } from '@/lib/gifts/public-service';

interface Props {
	gifts: PublicGiftDTO[];
	categories: PublicCatalogCategory[];
	initialQuery: PublicCatalogFilters & { sort: PublicSortKey; page: number };
}

export function GiftCatalogClient({ gifts, categories, initialQuery }: Props) {
	const router = useRouter();
	const pathname = usePathname();

	const [filters, setFilters] = useState<PublicCatalogFilters>(() => ({
		...DEFAULT_PUBLIC_FILTERS,
		search: initialQuery.search,
		category: initialQuery.category,
		onlyAvailable: initialQuery.onlyAvailable,
		onlyFeatured: initialQuery.onlyFeatured,
	}));
	const [sort, setSort] = useState<PublicSortKey>(initialQuery.sort);
	const [page, setPage] = useState(initialQuery.page);

	const filtered = useMemo(
		() => sortPublicGifts(filterPublicGifts(gifts, filters), sort),
		[gifts, filters, sort],
	);
	const paginated = useMemo(
		() => paginatePublicGifts(filtered, page, 12),
		[filtered, page],
	);

	useEffect(() => {
		const params = new URLSearchParams();
		if (filters.search) params.set('q', filters.search);
		if (filters.category) params.set('category', filters.category);
		if (filters.onlyAvailable) params.set('onlyAvailable', '1');
		if (filters.onlyFeatured) params.set('onlyFeatured', '1');
		if (sort !== 'featured') params.set('sort', sort);
		if (page > 1) params.set('page', String(page));
		const qs = params.toString();
		router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [filters, sort, page, pathname]);

	const update = (patch: Partial<PublicCatalogFilters>) => {
		setFilters((prev) => ({ ...prev, ...patch }));
		setPage(1);
	};

	return (
		<div>
			<form
				role="search"
				aria-label="Buscar presentes"
				className="flex flex-col gap-3 md:flex-row md:items-end"
				onSubmit={(e) => e.preventDefault()}
			>
				<div className="relative flex-1">
					<label htmlFor="gift-search" className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7A6A4A]">
						Buscar presente
					</label>
					<Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#8A7A5B]" aria-hidden="true" />
					<input
						id="gift-search"
						type="search"
						value={filters.search}
						onChange={(e) => update({ search: e.target.value })}
						placeholder="Ex.: panelas, cozinha…"
						className="w-full rounded-full border border-[#D6C9A8] bg-white py-3 pl-10 pr-4 text-sm text-[#17231D] placeholder:text-[#A99B8B] focus:border-[#D6A45B] focus:outline-none focus:ring-2 focus:ring-[#D6A45B]/50"
					/>
				</div>
				<div>
					<label htmlFor="gift-category" className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7A6A4A]">
						Categoria
					</label>
					<select
						id="gift-category"
						value={filters.category}
						onChange={(e) => update({ category: e.target.value })}
						className="w-full rounded-full border border-[#D6C9A8] bg-white px-4 py-3 text-sm text-[#17231D] focus:border-[#D6A45B] focus:outline-none focus:ring-2 focus:ring-[#D6A45B]/50 md:w-56"
					>
						<option value="">Todas as categorias</option>
						{categories.map((c) => (
							<option key={c.id} value={c.name}>
								{c.name}
							</option>
						))}
					</select>
				</div>
				<div className="flex flex-wrap gap-2">
					<button
						type="button"
						aria-pressed={filters.onlyAvailable}
						onClick={() => update({ onlyAvailable: !filters.onlyAvailable })}
						className={`rounded-full border px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.12em] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D6A45B] ${filters.onlyAvailable ? 'border-[#17231D] bg-[#17231D] text-white' : 'border-[#D6C9A8] bg-white text-[#5C564C] hover:border-[#D6A45B]'}`}
					>
						Só disponíveis
					</button>
					<button
						type="button"
						aria-pressed={filters.onlyFeatured}
						onClick={() => update({ onlyFeatured: !filters.onlyFeatured })}
						className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.12em] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D6A45B] ${filters.onlyFeatured ? 'border-[#D6A45B] bg-[#FFF6E3] text-[#7A5A1E]' : 'border-[#D6C9A8] bg-white text-[#5C564C] hover:border-[#D6A45B]'}`}
					>
						<GiftIcon size={13} aria-hidden="true" /> Destaques
					</button>
				</div>
			</form>

			<div className="mt-5 flex flex-wrap items-center justify-between gap-3">
				<p aria-live="polite" className="text-sm text-[#6B6257]">
					{paginated.total === 0
						? 'Nenhum presente encontrado com esses filtros.'
						: `${paginated.total} ${paginated.total === 1 ? 'presente' : 'presentes'}${paginated.totalPages > 1 ? ` — página ${paginated.page} de ${paginated.totalPages}` : ''}`}
				</p>
				<label htmlFor="gift-sort" className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7A6A4A]">
					Ordenar
					<select
						id="gift-sort"
						value={sort}
						onChange={(e) => { setSort(e.target.value as PublicSortKey); setPage(1); }}
						className="rounded-full border border-[#D6C9A8] bg-white px-3 py-2 text-sm normal-case tracking-normal text-[#17231D] focus:border-[#D6A45B] focus:outline-none focus:ring-2 focus:ring-[#D6A45B]/50"
					>
						<option value="featured">Destaques primeiro</option>
						<option value="title">Nome (A–Z)</option>
						<option value="priceAsc">Menor preço</option>
						<option value="priceDesc">Maior preço</option>
						<option value="availability">Menor disponibilidade</option>
					</select>
				</label>
			</div>

			{paginated.items.length === 0 ? (
				<div className="mt-8 flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[#D6C9A8] bg-white/60 px-6 py-14 text-center">
					<PackageSearch size={36} strokeWidth={1.2} className="text-[#B98A3A]" aria-hidden="true" />
					<p className="font-serif text-xl text-[#17231D]">Nenhum presente por aqui… ainda.</p>
					<p className="max-w-md text-sm leading-6 text-[#6B6257]">
						Tente outra busca ou limpe os filtros. Sua generosidade será muito bem-vinda.
					</p>
					<button
						type="button"
						onClick={() => { setFilters({ ...DEFAULT_PUBLIC_FILTERS }); setSort('featured'); setPage(1); }}
						className="mt-2 rounded-full bg-[#17231D] px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-white transition hover:bg-[#243A2E] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D6A45B]"
					>
						Limpar filtros
					</button>
				</div>
			) : (
				<>
					<ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" data-gifts-grid>
						{paginated.items.map((gift) => (
							<li key={gift.id}>
								<GiftCard gift={gift} />
							</li>
						))}
					</ul>
					{paginated.totalPages > 1 && (
						<nav aria-label="Paginação de presentes" className="mt-8 flex items-center justify-center gap-2">
							<button
								type="button"
								disabled={paginated.page <= 1}
								onClick={() => setPage((p) => Math.max(1, p - 1))}
								className="rounded-full border border-[#D6C9A8] bg-white px-4 py-2 text-sm text-[#17231D] transition enabled:hover:border-[#D6A45B] disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D6A45B]"
							>
								Anterior
							</button>
							<span aria-current="page" className="px-2 text-sm text-[#6B6257]">
								{paginated.page} / {paginated.totalPages}
							</span>
							<button
								type="button"
								disabled={paginated.page >= paginated.totalPages}
								onClick={() => setPage((p) => Math.min(paginated.totalPages, p + 1))}
								className="rounded-full border border-[#D6C9A8] bg-white px-4 py-2 text-sm text-[#17231D] transition enabled:hover:border-[#D6A45B] disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D6A45B]"
							>
								Próxima
							</button>
						</nav>
					)}
				</>
			)}
		</div>
	);
}
