'use client';

/**
 * Compras declaradas e fila de Revisões (ETAPA 06.5)
 *
 * Uma tabela com dois modos: 'all' (/compras) mostra tudo; 'review'
 * (/revisoes) só o que precisa de decisão (pending_review ou URL
 * divergente). Ações derivam da máquina de estados via
 * purchaseAllowedActions — botões presented = transições válidas.
 * Cancelar pede motivo (registra justificativa na auditoria).
 */

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, PackageCheck, XCircle, Loader2, ClipboardList } from 'lucide-react';
import { setPurchaseStatusAction } from '@/app/actions/gift-admin-ops.action';
import { purchaseAllowedActions, PURCHASE_STATUS_LABELS, PURCHASE_ACTION_LABELS, type AdminPurchaseAction } from '@/lib/gifts/admin-ops-utils';
import type { PurchaseRow } from '@/lib/gifts/admin-ops-dto';

export type { PurchaseRow };

const MATCH_LABELS: Record<string, string> = {
	unverified: 'não verificada',
	matched: 'corresponde',
	probable: 'provável',
	needs_review: 'revisar',
	mismatch: ' divergente',
};

const ACTION_ICONS: Record<AdminPurchaseAction, typeof Check> = {
	acknowledged: Check,
	received: PackageCheck,
	cancelled: XCircle,
};

export function PurchasesReviewClient({ rows, mode }: { rows: PurchaseRow[]; mode: 'all' | 'review' }) {
	const router = useRouter();
	const [busyId, setBusyId] = useState<string | null>(null);
	const [reasonFor, setReasonFor] = useState<string | null>(null);
	const [reason, setReason] = useState('');
	const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

	async function act(purchaseId: string, target: AdminPurchaseAction, reasonText?: string) {
		setBusyId(purchaseId);
		setMessage(null);
		const res = await setPurchaseStatusAction({ purchaseId, targetStatus: target, ...(reasonText ? { reason: reasonText } : {}) });
		setBusyId(null);
		setReasonFor(null);
		setReason('');
		setMessage(res.success
			? { tone: 'ok', text: 'Situação atualizada.' }
			: { tone: 'error', text: res.error || 'Não foi possível alterar.' });
		router.refresh();
	}

	function onAction(purchaseId: string, target: AdminPurchaseAction) {
		if (target === 'cancelled') {
			setReasonFor(reasonFor === purchaseId ? null : purchaseId);
			return;
		}
		void act(purchaseId, target);
	}

	return (
		<div className="space-y-space-lg">
			{message && (
				<p role="status" className={`rounded-lg border px-4 py-2 text-body-sm ${message.tone === 'ok' ? 'border-green-200 bg-green-50 text-green-800' : 'border-error/20 bg-error-container/10 text-error'}`}>
					{message.text}
				</p>
			)}

			{rows.length === 0 ? (
				<p className="rounded-xl border border-dashed border-outline-variant/30 p-space-lg text-center text-body-md text-on-surface-variant">
					{mode === 'review' ? 'Nenhuma declaração em revisão — tudo em ordem.' : 'Nenhuma compra declarada ainda.'}
				</p>
			) : (
				<ul className="space-y-3">
					{rows.map((row) => {
						const actions = purchaseAllowedActions(row.status as 'reported');
						const iconBusy = busyId === row.id;
						return (
							<li key={row.id} className="rounded-xl border border-outline-variant/20 bg-surface-container-lowest p-space-md shadow-sm">
								<div className="flex flex-wrap items-start justify-between gap-3">
									<div className="min-w-0">
										<p className="font-medium text-on-surface">
											{row.giftTitle} × {row.quantity}
											<span className="ml-2 rounded bg-surface-container-high px-2 py-0.5 text-body-xs text-on-surface-variant">
												{PURCHASE_STATUS_LABELS[row.status as keyof typeof PURCHASE_STATUS_LABELS] ?? row.status}
											</span>
										</p>
										<p className="mt-0.5 text-body-sm text-on-surface-variant">
											De: {row.guestName || row.giftId.slice(0, 8)} · {new Date(row.createdAt).toLocaleDateString('pt-BR')} · origem {row.source === 'guest' ? 'convidado' : 'administração'}
										</p>
										<p className="mt-0.5 text-body-sm text-on-surface-variant">
											URL informada ({MATCH_LABELS[row.productMatchStatus] ?? row.productMatchStatus}):{' '}
											<a href={row.reportedProductUrl} target="_blank" rel="noopener noreferrer nofollow" className="text-primary hover:underline">{row.reportedProductUrl.slice(0, 60)}{row.reportedProductUrl.length > 60 ? '…' : ''}</a>
										</p>
										{row.notes && <p className="mt-0.5 text-body-sm text-on-surface-variant italic">{row.notes}</p>}
									</div>
									{actions.length > 0 && (
										<div className="flex flex-wrap gap-2">
											{actions.map((target) => {
												const Icon = ACTION_ICONS[target];
												return (
													<button key={target} type="button" onClick={() => onAction(row.id, target)} disabled={iconBusy}
														aria-label={PURCHASE_ACTION_LABELS[target]}
														className={`inline-flex items-center gap-1 rounded-md border px-3 py-1.5 text-body-sm transition-colors disabled:opacity-50 ${target === 'cancelled' ? 'border-error/30 text-error hover:bg-error-container/10' : 'border-outline-variant/30 text-primary hover:bg-surface-container-low'}`}>
														{iconBusy ? <Loader2 size={14} className="animate-spin" /> : <Icon size={14} />}
														{PURCHASE_ACTION_LABELS[target]}
													</button>
												);
											})}
										</div>
									)}
								</div>
								{reasonFor === row.id && (
									<div className="mt-3 border-t border-outline-variant/20 pt-3">
										<label htmlFor={`reason-${row.id}`} className="mb-1 block text-body-sm font-medium text-on-surface">Motivo do cancelamento (vai para a auditoria)</label>
										<div className="flex flex-col gap-2 sm:flex-row">
											<input id={`reason-${row.id}`} value={reason} onChange={(e) => setReason(e.target.value)} className="w-full rounded-lg border border-outline-variant/20 bg-surface-container-lowest px-3 py-2 text-body-md focus:outline-none focus:ring-2 focus:ring-tertiary-fixed-dim" />
											<button type="button" disabled={iconBusy || reason.trim().length < 3} onClick={() => void act(row.id, 'cancelled', reason.trim())}
												className="inline-flex items-center gap-1 rounded-md bg-error px-4 py-2 text-body-sm text-white disabled:opacity-50">
												{iconBusy ? <Loader2 size={14} className="animate-spin" /> : <ClipboardList size={14} />} Confirmar cancelamento
											</button>
										</div>
									</div>
								)}
							</li>
						);
					})}
				</ul>
			)}
		</div>
	);
}