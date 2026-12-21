'use client';

/**
 * Listagem de presentes — controles client-side (ETAPA 06.2)
 *
 * Todo o catálogo chega serializado da Server Page (UMA consulta por
 * coleção); busca/filtros/ordenação/paginação são em memória sobre ele
 * (funções puras testadas em admin-list-utils.test.ts). Nenhuma requisição
 * por card (§40). Estados: vazio, sem resultados (§12).
 */

import { useMemo, useState } from 'react';
import { Search, ChevronLeft, ChevronRight, PackageOpen } from 'lucide-react';
import {
	filterGiftRows, sortGiftRows, paginate, PAGE_SIZE,
	DEFAULT_FILTERS,
	type ListFilters, type PublicationFilter, type AvailabilityFilter, type SortKey,
} from '@/lib/gifts/admin-list-utils';
import { GiftsTable } from './GiftsTable';
import type { GiftRowDTO } from '@/lib/gifts/admin-dto';

const PUBLICATION_OPTIONS: Array<[PublicationFilter, string]> = [
	['all', 'Todos os estados'], ['published', 'Publicados'], ['draft', 'Rascunhos'], ['archived', 'Arquivados'],
];
const AVAILABILITY_OPTIONS: Array<[AvailabilityFilter, string]> = [
	['all', 'Qualquer disponibilidade'], ['available', 'Disponíveis'], ['reserved', 'Reservados'], ['fulfilled', 'Totalmente preenchidos'],
];
const SORT_OPTIONS: Array<[SortKey, string]> = [
	['order', 'Ordem personalizada'], ['title', 'Nome'], ['createdAt', 'Data de cadastro'], ['updatedAt', 'Data de atualização'],
	['priceAsc', 'Menor preço'], ['priceDesc', 'Maior preço'], ['availability', 'Disponibilidade'],
];
const PRICE_RANGES = [
	[0, 'Qualquer preço'], [10000, 'Até R$ 100'], [30000, 'Até R$ 300'], [60000, 'Até R$ 600'], [0, 'Acima de R$ 600'],
] as const;

const selectClass = 'rounded-lg border border-outline-variant/20 bg-surface-container-lowest px-3 py-2 text-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-tertiary-fixed-dim';

export function GiftsListClient({ rows, categories, totalCount }: { rows: GiftRowDTO[]; categories: string[]; totalCount: number }) {
	const [filters, setFilters] = useState<ListFilters>(DEFAULT_FILTERS);
	const [sortKey, setSortKey] = useState<SortKey>('order');
	const [page, setPage] = useState(1);
	const [priceIdx, setPriceIdx] = useState(0);

	const filtered = useMemo(() => {
		const max = priceIdx === 0 || priceIdx === PRICE_RANGES.length - 1 ? undefined : PRICE_RANGES[priceIdx][0] as number;
		const min = priceIdx === PRICE_RANGES.length - 1 ? PRICE_RANGES[priceIdx - 1][0] as number : undefined;
		const active: ListFilters = { ...filters, priceMaxCents: max, priceMinCents: min };
		return sortGiftRows(filterGiftRows(rows, active), sortKey);
	}, [rows, filters, sortKey, priceIdx]);

	const page1 = paginate(filtered, page, PAGE_SIZE);
	const set = (patch: Partial<ListFilters>) => { setFilters((f) => ({ ...f, ...patch })); setPage(1); };

	return (
		<div className="space-y-space-lg">
			{/* Barra de controles */}
			<div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center">
				<div className="relative flex-1 min-w-[220px]">
					<Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant/60" aria-hidden />
					<input
						type="search"
						value={filters.search}
						onChange={(e) => set({ search: e.target.value })}
						placeholder="Buscar por nome, loja ou categoria…"
						aria-label="Buscar presentes"
						className={`${selectClass} w-full pl-9`}
					/>
				</div>
				<label className="sr-only" htmlFor="f-publication">Estado de publicação</label>
				<select id="f-publication" className={selectClass} value={filters.publication} onChange={(e) => set({ publication: e.target.value as PublicationFilter })}>
					{PUBLICATION_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
				</select>
				<label className="sr-only" htmlFor="f-availability">Disponibilidade</label>
				<select id="f-availability" className={selectClass} value={filters.availability} onChange={(e) => set({ availability: e.target.value as AvailabilityFilter })}>
					{AVAILABILITY_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
				</select>
				<label className="sr-only" htmlFor="f-category">Categoria</label>
				<select id="f-category" className={selectClass} value={filters.category} onChange={(e) => set({ category: e.target.value })}>
					<option value="">Todas as categorias</option>
					{categories.map((c) => <option key={c} value={c}>{c}</option>)}
				</select>
				<label className="sr-only" htmlFor="f-price">Faixa de preço</label>
				<select id="f-price" className={selectClass} value={priceIdx} onChange={(e) => { setPriceIdx(Number(e.target.value)); setPage(1); }}>
					{PRICE_RANGES.map(([, l], i) => <option key={i} value={i}>{l}</option>)}
				</select>
				<label className="sr-only" htmlFor="f-sort">Ordenação</label>
				<select id="f-sort" className={selectClass} value={sortKey} onChange={(e) => { setSortKey(e.target.value as SortKey); setPage(1); }}>
					{SORT_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
				</select>
			</div>

			{/* Resultado */}
			{filtered.length === 0 ? (
				<div className="rounded-xl border border-dashed border-outline-variant/30 bg-surface-container-low p-space-xl text-center">
					<PackageOpen size={32} className="mx-auto mb-3 text-on-surface-variant/50" aria-hidden />
					{totalCount === 0 ? (
						<>
							<p className="text-body-md font-medium text-on-surface">Nenhum presente cadastrado</p>
							<p className="mt-1 text-body-sm text-on-surface-variant">Cadastre pelo link da loja ou manualmente em “Novo presente”.</p>
						</>
					) : (
						<>
							<p className="text-body-md font-medium text-on-surface">Nenhum resultado para os filtros atuais</p>
							<button type="button" onClick={() => { setFilters(DEFAULT_FILTERS); setPriceIdx(0); setPage(1); }} className="mt-2 text-body-sm text-primary hover:underline">
								Limpar filtros
							</button>
						</>
					)}
				</div>
			) : (
				<>
					<GiftsTable rows={page1.items} />
					{page1.totalPages > 1 && (
						<div className="flex items-center justify-between text-body-sm text-on-surface-variant">
							<span>{page1.total} presente{page1.total !== 1 ? 's' : ''} filtrado{page1.total !== 1 ? 's' : ''}</span>
							<div className="flex items-center gap-2">
								<button type="button" disabled={page1.page <= 1} onClick={() => setPage(page1.page - 1)} aria-label="Página anterior"
									className="rounded-lg border border-outline-variant/20 p-2 disabled:opacity-40 hover:bg-surface-container-low">
									<ChevronLeft size={16} />
								</button>
								<span className="tabular-nums">{page1.page} / {page1.totalPages}</span>
								<button type="button" disabled={page1.page >= page1.totalPages} onClick={() => setPage(page1.page + 1)} aria-label="Próxima página"
									className="rounded-lg border border-outline-variant/20 p-2 disabled:opacity-40 hover:bg-surface-container-low">
									<ChevronRight size={16} />
								</button>
							</div>
						</div>
					)}
				</>
			)}
		</div>
	);
}