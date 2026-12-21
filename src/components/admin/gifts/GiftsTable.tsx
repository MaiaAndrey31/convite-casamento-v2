'use client';

/**
 * Tabela/cards da listagem de presentes (ETAPA 06.2)
 *
 * Desktop (lg+): tabela. Mobile: cards empilhados — NUNCA uma tabela
 * comprimida até ilegibilidade (§10 do briefing).
 *
 * IMAGENS (§18): imagens de lojas externas são conteúdo não confiável.
 * Esta visualização usa <img> nativo com `referrerPolicy="no-referrer"`
 * (não envia referrer/cookies da nossa origem à loja) e fallback visual
 * quando a imagem falha. NENHUM proxy ou liberação de next/image foi
 * criada. Limitação documentada no doc da ETAPA 06: o navegador do admin
 * resolve a imagem diretamente na loja; a decisão definitiva de origem
 * de imagens de importação acontece no cadastro (06.3).
 */

import { useState } from 'react';
import Link from 'next/link';
import { Gift } from 'lucide-react';
import type { GiftRowDTO } from '@/lib/gifts/admin-dto';
import { formatBrl } from '@/lib/gifts/admin-dto';
import { PUBLICATION_BADGES, DERIVED_BADGES, StatusBadge } from './GiftBadges';

function GiftThumb({ imageUrl, title }: { imageUrl?: string; title: string }) {
	const [failed, setFailed] = useState(false);
	if (!imageUrl || failed) {
		return (
			<div className="flex h-10 w-10 items-center justify-center rounded-lg bg-surface-container-high text-on-surface-variant" aria-label={`Sem imagem: ${title}`}>
				<Gift size={18} />
			</div>
		);
	}
	return (
		// eslint-disable-next-line @next/next/no-img-element
		<img
			src={imageUrl}
			alt=""
			referrerPolicy="no-referrer"
			loading="lazy"
			onError={() => setFailed(true)}
			className="h-10 w-10 rounded-lg object-cover"
		/>
	);
}

function Qty({ label, value }: { label: string; value: number }) {
	return (
		<span className="tabular-nums">
			<span className="sr-only">{label}: </span>
			{value}
		</span>
	);
}

export function GiftsTable({ rows }: { rows: GiftRowDTO[] }) {
	return (
		<>
			{/* Tabela — desktop */}
			<div className="hidden overflow-x-auto rounded-xl border border-outline-variant/20 bg-surface-container-lowest shadow-sm lg:block">
				<table className="w-full text-left text-body-sm">
					<thead className="border-b border-outline-variant/20 text-label-md uppercase tracking-widest text-on-surface-variant">
						<tr>
							<th className="px-4 py-3">Presente</th>
							<th className="px-4 py-3">Loja / Categoria</th>
							<th className="px-4 py-3 text-right">Preço</th>
							<th className="px-4 py-3 text-right">Desej./Disp./Reserv./Compr.</th>
							<th className="px-4 py-3">Estado</th>
							<th className="px-4 py-3" />
						</tr>
					</thead>
					<tbody>
						{rows.map((row) => (
							<tr key={row.id} className="border-b border-outline-variant/10 last:border-0 hover:bg-surface-container-low/50">
								<td className="px-4 py-3">
									<div className="flex items-center gap-3">
										<GiftThumb imageUrl={row.imageUrl} title={row.title} />
										<div>
											<Link href={`/admin/presentes/${row.id}`} className="font-medium text-primary hover:underline">
												{row.title}
											</Link>
											{row.featured && <span className="ml-2 text-label-sm text-tertiary-fixed-dim">★ destaque</span>}
										</div>
									</div>
								</td>
								<td className="px-4 py-3 text-on-surface-variant">
									{row.storeName}
									<br />
									{row.categoryName}
								</td>
								<td className="px-4 py-3 text-right tabular-nums">{formatBrl(row.estimatedPriceInCents)}</td>
								<td className="px-4 py-3 text-right">
									<Qty label="Desejado" value={row.desired} /> / <Qty label="Disponível" value={row.available} /> /{' '}
									<Qty label="Reservado" value={row.reserved} /> / <Qty label="Comprado" value={row.purchased} />
								</td>
								<td className="px-4 py-3">
									<div className="flex flex-col gap-1">
										<StatusBadge def={PUBLICATION_BADGES[row.publicationStatus]} />
										<StatusBadge def={DERIVED_BADGES[row.derived]} size={12} />
									</div>
								</td>
								<td className="px-4 py-3 text-right">
									<Link href={`/admin/presentes/${row.id}`} className="text-primary hover:underline">
										Editar
									</Link>
								</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>

			{/* Cards — mobile */}
			<div className="space-y-3 lg:hidden">
				{rows.map((row) => (
					<div key={row.id} className="rounded-xl border border-outline-variant/20 bg-surface-container-lowest p-4 shadow-sm">
						<div className="flex items-start gap-3">
							<GiftThumb imageUrl={row.imageUrl} title={row.title} />
							<div className="min-w-0 flex-1">
								<Link href={`/admin/presentes/${row.id}`} className="font-medium text-primary hover:underline">
									{row.title}
								</Link>
								<p className="text-body-sm text-on-surface-variant">
									{row.storeName} · {row.categoryName}
								</p>
							</div>
						</div>
						<div className="mt-3 flex flex-wrap items-center gap-2">
							<StatusBadge def={PUBLICATION_BADGES[row.publicationStatus]} />
							<StatusBadge def={DERIVED_BADGES[row.derived]} size={12} />
						</div>
						<dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-body-sm">
							<dt className="text-on-surface-variant">Preço</dt>
							<dd className="text-right tabular-nums">{formatBrl(row.estimatedPriceInCents)}</dd>
							<dt className="text-on-surface-variant">Desejado / Disponível</dt>
							<dd className="text-right tabular-nums">{row.desired} / {row.available}</dd>
							<dt className="text-on-surface-variant">Reservado / Comprado</dt>
							<dd className="text-right tabular-nums">{row.reserved} / {row.purchased}</dd>
						</dl>
					</div>
				))}
			</div>
		</>
	);
}