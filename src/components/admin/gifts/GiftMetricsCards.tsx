/**
 * Cards de indicadores + progresso + estimativas (ETAPA 06.2)
 *
 * Server Component puro (sem estado). Os valores vêm prontos de
 * buildGiftsOverview — escopos documentados em admin-metrics.ts.
 * Estimativas financeiras são EXPLICITAMENTE rótuladas como estimativas
 * (§8): não são faturamento nem pagamentos processados.
 */

import { Gift, CheckCircle, FileEdit, Archive, Boxes, CircleCheckBig, CalendarClock, PackageCheck, AlertTriangle, type LucideIcon } from 'lucide-react';
import type { GiftsOverview } from '@/lib/gifts/admin-metrics';
import { formatBrl } from '@/lib/gifts/admin-dto';

export function GiftMetricsCards({ overview }: { overview: GiftsOverview }) {
	const { metrics: m, finance: f } = overview;
	const cards: Array<{ label: string; value: number; subtext?: string; icon: LucideIcon; color?: string }> = [
		{ label: 'Produtos cadastrados', value: m.totalGifts, icon: Gift },
		{ label: 'Publicados', value: m.published, icon: CheckCircle, color: 'text-green-700' },
		{ label: 'Rascunhos', value: m.draft, icon: FileEdit },
		{ label: 'Arquivados', value: m.archived, icon: Archive },
		{ label: 'Unidades desejadas', value: m.desiredUnits, subtext: 'produtos não arquivados', icon: Boxes },
		{ label: 'Unidades disponíveis', value: m.availableUnits, icon: CircleCheckBig, color: 'text-green-700' },
		{ label: 'Unidades reservadas', value: m.reservedUnits, subtext: m.reservationsExpiringSoon > 0 ? `${m.reservationsExpiringSoon} expiram em ≤ 1 h` : undefined, icon: CalendarClock },
		{ label: 'Compras informadas', value: m.purchasedUnits, subtext: `${m.receivedUnits} recebidas`, icon: PackageCheck },
		{ label: 'Pendentes de revisão', value: m.pendingReviewUnits, icon: AlertTriangle, color: m.pendingReviewUnits > 0 ? 'text-error' : undefined },
	];

	return (
		<div className="space-y-space-lg">
			<div className="grid gap-space-md sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
				{cards.map((card) => {
					const Icon = card.icon;
					return (
						<div key={card.label} className="rounded-xl border border-outline-variant/20 bg-surface-container-lowest p-space-lg shadow-sm">
							<div className="mb-space-md flex items-center gap-3">
								<div className="flex h-10 w-10 items-center justify-center rounded-full bg-secondary-container/50">
									<Icon size={20} className={card.color ?? 'text-primary-container'} />
								</div>
								<span className="text-label-md uppercase tracking-widest text-on-surface-variant">{card.label}</span>
							</div>
							<p className="text-display-hero-mobile font-light tabular-nums text-primary md:text-headline-lg">{card.value}</p>
							{card.subtext && <p className="mt-space-xs text-body-sm text-on-surface-variant">{card.subtext}</p>}
						</div>
					);
				})}
			</div>

			{/* Progresso de compras — reservas NÃO contam como compras */}
			<div className="rounded-xl border border-outline-variant/20 bg-surface-container-low p-space-lg shadow-sm">
				<h2 className="mb-space-md text-headline-sm text-primary">Progresso da lista</h2>
				<p className="text-body-sm text-on-surface-variant">
					{m.purchasedUnits} de {m.desiredUnits} unidades com compra informada ({m.purchaseProgressPct}%).
					{' '}{m.reservedUnits} reservadas não contam como compras concluídas; {m.receivedUnits} recebidas já estão incluídas nas informadas.
				</p>
				<div className="mt-space-md h-3 w-full overflow-hidden rounded-full bg-surface-container-high" role="progressbar" aria-valuenow={m.purchaseProgressPct} aria-valuemin={0} aria-valuemax={100} aria-label="Progresso de compras da lista">
					<div className="h-full rounded-full bg-primary-container transition-all duration-500" style={{ width: `${m.purchaseProgressPct}%` }} />
				</div>
			</div>

			{/* Estimativas financeiras — rótulo explícito */}
			<div className="rounded-xl border border-outline-variant/20 bg-surface-container-lowest p-space-lg shadow-sm">
				<h2 className="text-headline-sm text-primary">Valor estimado da lista</h2>
				<p className="mt-1 text-body-sm text-on-surface-variant">
					Estimativa com base nos preços informados dos produtos publicados. Não representa faturamento,
					pagamentos processados ou valores pagos pelos convidados.
				</p>
				<dl className="mt-space-md grid gap-4 sm:grid-cols-3">
					<div>
						<dt className="text-label-md uppercase tracking-widest text-on-surface-variant">Total da lista</dt>
						<dd className="text-headline-sm tabular-nums text-primary">{formatBrl(f.publishedTotalCents)}</dd>
					</div>
					<div>
						<dt className="text-label-md uppercase tracking-widest text-on-surface-variant">Unidades com compra informada</dt>
						<dd className="text-headline-sm tabular-nums text-primary">{formatBrl(f.purchasedTotalCents)}</dd>
					</div>
					<div>
						<dt className="text-label-md uppercase tracking-widest text-on-surface-variant">Unidades ainda disponíveis</dt>
						<dd className="text-headline-sm tabular-nums text-primary">{formatBrl(f.availableTotalCents)}</dd>
					</div>
				</dl>
				{(f.withoutPrice > 0 || f.otherCurrency > 0) && (
					<p className="mt-space-md text-body-sm text-on-surface-variant">
						{f.withoutPrice > 0 && `${f.withoutPrice} produto${f.withoutPrice !== 1 ? 's' : ''} sem preço informado `}
						{f.withoutPrice > 0 && f.otherCurrency > 0 && 'e '}
						{f.otherCurrency > 0 && `${f.otherCurrency} em outra moeda ${f.otherCurrency !== 1 ? 'estão' : 'está'} fora da estimativa`}
						.
					</p>
				)}
			</div>
		</div>
	);
}