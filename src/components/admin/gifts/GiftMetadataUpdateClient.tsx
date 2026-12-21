'use client';

/**
 * Atualização Seletiva de Metadados (ETAPA 06.3, §21)
 *
 * Fluxo em duas etapas com o contrato da ETAPA 05:
 * 1. "Buscar diferenças" → previewGiftMetadataUpdateAction monta a tabela
 *    valor atual × novo valor (buildMergeProposal);
 * 2. checkboxes pré-marcados pelos sugeridos (só campos importados que
 *    divergem) → applyGiftMetadataUpdateAction grava SOMENTE a escolha.
 *
 * Campos editados à mão pelo admin (origem 'admin') NUNCA vêm marcados;
 * sobrescrevê-los exige seleção explícita (proteção de merge).
 */

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { RefreshCw, Loader2, ShieldAlert, Check } from 'lucide-react';
import { previewGiftMetadataUpdateAction, applyGiftMetadataUpdateAction } from '@/app/actions/gift-metadata-update.action';
import type { MergeProposal, MergeableField } from '@/lib/gifts/metadata/merge-policy';
import { formatBrl } from '@/lib/gifts/admin-dto';
import type { GiftEditData } from './GiftEditClient';

/** Campos que existem no domínio Gift (persistíveis via merge). */
const PERSISTABLE: MergeableField[] = ['title', 'description', 'mainImageUrl', 'additionalImageUrls', 'estimatedPriceInCents', 'currency', 'storeName', 'canonicalUrl'];

const FIELD_LABELS: Record<string, string> = {
	title: 'Título', description: 'Descrição', mainImageUrl: 'Imagem principal',
	additionalImageUrls: 'Imagens adicionais', estimatedPriceInCents: 'Preço estimado',
	currency: 'Moeda', storeName: 'Loja', canonicalUrl: 'URL canônica',
	brand: 'Marca', model: 'Modelo', sku: 'SKU', gtin: 'GTIN/EAN',
	variants: 'Variantes', storeAvailability: 'Disponibilidade na loja',
};

function fieldValue(key: MergeableField, value: unknown): string {
	if (value === undefined || value === null || value === '') return '—';
	if (key === 'estimatedPriceInCents') return formatBrl(value as number);
	if (Array.isArray(value)) return `${value.length} item(ns)`;
	const s = String(value);
	return s.length > 60 ? `${s.slice(0, 60)}…` : s;
}

export function GiftMetadataUpdateClient({ gift }: { gift: GiftEditData }) {
	const router = useRouter();
	const [url, setUrl] = useState(gift.productUrl);
	const [busy, setBusy] = useState<'preview' | 'apply' | null>(null);
	const [proposal, setProposal] = useState<MergeProposal | null>(null);
	const [selected, setSelected] = useState<Set<MergeableField>>(new Set());
	const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

	async function fetchDiff() {
		setBusy('preview');
		setMessage(null);
		setProposal(null);
		const res = await previewGiftMetadataUpdateAction({ giftId: gift.giftId, url });
		setBusy(null);
		if (!res.success || !res.data) {
			setMessage({ tone: 'error', text: res.error || 'Não foi possível comparar com a loja.' });
			return;
		}
		setProposal(res.data.proposal);
		setSelected(new Set(res.data.proposal.suggestedFields.filter((f) => PERSISTABLE.includes(f))));
	}

	function toggle(field: MergeableField) {
		setSelected((prev) => {
			const next = new Set(prev);
			if (next.has(field)) next.delete(field);
			else next.add(field);
			return next;
		});
	}

	async function apply() {
		if (selected.size === 0) {
			setMessage({ tone: 'error', text: 'Selecione ao menos um campo.' });
			return;
		}
		setBusy('apply');
		setMessage(null);
		const res = await applyGiftMetadataUpdateAction({ giftId: gift.giftId, selectedFields: Array.from(selected) });
		setBusy(null);
		if (!res.success) {
			setMessage({ tone: 'error', text: res.error || 'Não foi possível aplicar os campos.' });
			return;
		}
		setProposal(null);
		setMessage({ tone: 'ok', text: `Campos atualizados: ${res.data?.updated.length ?? 0}.` });
		router.refresh();
	}

	const persistableRows = proposal?.rows.filter((r) => PERSISTABLE.includes(r.field)) ?? [];
	const referenceRows = proposal?.rows.filter((r) => !PERSISTABLE.includes(r.field)) ?? [];

	return (
		<section className="rounded-xl border border-outline-variant/20 bg-surface-container-lowest p-space-lg shadow-sm">
			<h2 className="text-headline-sm text-primary">Atualizar dados da loja</h2>
			<p className="mt-1 text-body-sm text-on-surface-variant">
				{gift.metadataFetchedAt
					? `Última atualização de metadados: ${new Date(gift.metadataFetchedAt).toLocaleString('pt-BR')}.`
					: 'Este presente ainda não teve metadados atualizados pela loja.'}{' '}
				A comparação mostra o valor atual ao lado do novo, e nada é alterado sem sua seleção.
			</p>

			<div className="mt-3 flex flex-col gap-2 sm:flex-row">
				<input
					type="url" value={url} onChange={(e) => setUrl(e.target.value)}
					className="w-full rounded-lg border border-outline-variant/20 bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-tertiary-fixed-dim sm:flex-1"
					aria-label="URL do produto na loja"
				/>
				<button type="button" onClick={fetchDiff} disabled={busy !== null || url.trim() === ''} className="inline-flex items-center gap-2 rounded-md border border-outline-variant/30 px-5 py-2 text-body-sm text-primary transition-colors hover:bg-surface-container-low disabled:opacity-50">
					{busy === 'preview' ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Buscar diferenças
				</button>
			</div>

			{message && (
				<p role="status" className={`mt-3 rounded-lg border px-4 py-2 text-body-sm ${message.tone === 'ok' ? 'border-green-200 bg-green-50 text-green-800' : 'border-error/20 bg-error-container/10 text-error'}`}>
					{message.text}
				</p>
			)}

			{proposal && (
				<div className="mt-4 space-y-4">
					{proposal.conflictingFields.filter((f) => PERSISTABLE.includes(f)).length > 0 && (
						<p className="flex items-start gap-2 rounded-lg border border-tertiary-fixed/40 bg-tertiary-fixed/10 px-4 py-2 text-body-sm text-primary">
							<ShieldAlert size={15} className="mt-0.5 shrink-0" aria-hidden />
							Há campos editados manualmente por vocês: eles não vieram pré-marcados e só mudam se você marcar.
						</p>
					)}

					<div className="overflow-x-auto">
						<table className="w-full min-w-[560px] border-collapse text-left text-body-sm">
							<thead>
								<tr className="border-b border-outline-variant/20 text-label-md uppercase tracking-widest text-on-surface-variant">
									<th className="py-2 pr-2"> </th>
									<th className="py-2 pr-3">Campo</th>
									<th className="py-2 pr-3">Valor atual</th>
									<th className="py-2">Valor na loja</th>
								</tr>
							</thead>
							<tbody>
								{persistableRows.map((row) => {
									const editable = row.differing;
									const checked = selected.has(row.field);
									const adminOrigin = row.currentOrigin === 'admin';
									return (
										<tr key={row.field} className={`border-b border-outline-variant/10 ${!editable ? 'opacity-60' : ''}`}>
											<td className="py-2 pr-2">
												{editable && (
													<input type="checkbox" checked={checked} onChange={() => toggle(row.field)} aria-label={`Atualizar ${FIELD_LABELS[row.field] ?? row.field}`} className="h-4 w-4 accent-primary-container" />
												)}
											</td>
											<td className="py-2 pr-3 font-medium text-on-surface">
												{FIELD_LABELS[row.field] ?? row.field}
												{adminOrigin && editable && <span className="ml-2 rounded bg-tertiary-fixed/10 px-1.5 py-0.5 text-body-xs text-primary">editado à mão</span>}
											</td>
											<td className="py-2 pr-3 text-on-surface-variant">{fieldValue(row.field, row.currentValue)}</td>
											<td className="py-2 text-on-surface">{fieldValue(row.field, row.newValue)}</td>
										</tr>
									);
								})}
								{persistableRows.length === 0 && (
									<tr><td colSpan={4} className="py-3 text-on-surface-variant">Nenhum campo persistível divergiu — o cadastro está em dia.</td></tr>
								)}
							</tbody>
						</table>
					</div>

					{referenceRows.length > 0 && (
						<details className="text-body-sm text-on-surface-variant">
							<summary className="cursor-pointer hover:text-primary">Informações da loja que não são gravadas no cadastro ({referenceRows.length})</summary>
							<ul className="mt-2 space-y-1">
								{referenceRows.map((row) => (
									<li key={row.field}>
										{FIELD_LABELS[row.field] ?? row.field}: <span className="text-on-surface">{fieldValue(row.field, row.newValue)}</span>
									</li>
								))}
							</ul>
						</details>
					)}

					<button type="button" onClick={apply} disabled={busy !== null || selected.size === 0} className="inline-flex items-center gap-2 rounded-md bg-primary-container px-5 py-2.5 text-label-md uppercase tracking-widest text-tertiary-fixed transition-all hover:bg-secondary disabled:opacity-50">
						{busy === 'apply' ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />} Aplicar {selected.size > 0 ? `${selected.size} campo(s)` : 'seleção'}
					</button>
				</div>
			)}
		</section>
	);
}