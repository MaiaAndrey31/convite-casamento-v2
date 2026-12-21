'use client';

/**
 * Reservas do evento (ETAPA 06.5)
 *
 * Leitura pura por padrão: o estado persistido é mostrado como está,
 * com destaque para ativas já expiradas (a disponibilidade efetiva é
 * decidida pela lógica de domínio, nunca aqui). A única escrita é a
 * reconciliação EXPLÍCITA por presente (única via que grava 'expired',
 * regra D4 — leitura nunca escreve).
 */

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { TimerReset, Loader2, CalendarClock } from 'lucide-react';
import { reconcileGiftReservationsAction } from '@/app/actions/gift-admin-ops.action';
import { RESERVATION_STATUS_LABELS } from '@/lib/gifts/admin-ops-utils';

export interface ReservationRow {
	id: string;
	giftId: string;
	giftTitle: string;
	guestName: string;
	quantity: number;
	status: string;
	expiresAt: string;
	createdAt: string;
}

const fmt = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export function ReservationsClient({ rows }: { rows: ReservationRow[] }) {
	const router = useRouter();
	const [busyGift, setBusyGift] = useState<string | null>(null);
	const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

	// Presentes com reservas ativas JÁ expiradas (por expiresAt) — a UI
	// oferece reconciliação; o servidor revalida tudo na transação.
	const now = Date.now();
	const expiredActiveGifts = new Set(
		rows.filter((r) => r.status === 'active' && new Date(r.expiresAt).getTime() <= now).map((r) => r.giftId),
	);

	async function reconcile(giftId: string) {
		setBusyGift(giftId);
		setMessage(null);
		const res = await reconcileGiftReservationsAction({ giftId });
		setBusyGift(null);
		setMessage(res.success
			? { tone: 'ok', text: res.data && res.data.expiredCount > 0 ? `${res.data.expiredCount} reserva(s) expirada(s) registradas.` : 'Nenhuma reserva precisava expirar agora.' }
			: { tone: 'error', text: res.error || 'Não foi possível reconciliar.' });
		router.refresh();
	}

	return (
		<div className="space-y-space-lg">
			{message && (
				<p role="status" className={`rounded-lg border px-4 py-2 text-body-sm ${message.tone === 'ok' ? 'border-green-200 bg-green-50 text-green-800' : 'border-error/20 bg-error-container/10 text-error'}`}>
					{message.text}
				</p>
			)}

			{expiredActiveGifts.size > 0 && (
				<div className="rounded-xl border border-tertiary-fixed/40 bg-tertiary-fixed/10 p-space-md">
					<p className="text-body-sm text-primary">
						Há reservas ativas com prazo vencido. Reconcilie para registrar a expiração (libera unidades com segurança):
					</p>
					<div className="mt-2 flex flex-wrap gap-2">
						{Array.from(expiredActiveGifts).map((giftId) => {
							const title = rows.find((r) => r.giftId === giftId)?.giftTitle ?? giftId;
							const busy = busyGift === giftId;
							return (
								<button key={giftId} type="button" onClick={() => void reconcile(giftId)} disabled={busy}
									className="inline-flex items-center gap-2 rounded-md bg-primary-container px-4 py-2 text-body-sm text-tertiary-fixed hover:bg-secondary disabled:opacity-50">
									{busy ? <Loader2 size={14} className="animate-spin" /> : <TimerReset size={14} />} Reconciliar: {title}
								</button>
							);
						})}
					</div>
				</div>
			)}

			{rows.length === 0 ? (
				<p className="rounded-xl border border-dashed border-outline-variant/30 p-space-lg text-center text-body-md text-on-surface-variant">
					Nenhuma reserva registrada ainda.
				</p>
			) : (
				<div className="overflow-x-auto rounded-xl border border-outline-variant/20 bg-surface-container-lowest shadow-sm">
					<table className="w-full min-w-[640px] border-collapse text-left text-body-sm">
						<thead>
							<tr className="border-b border-outline-variant/20 text-label-md uppercase tracking-widest text-on-surface-variant">
								<th className="px-4 py-3">Presente</th>
								<th className="px-4 py-3">Convidado</th>
								<th className="px-4 py-3">Qtd.</th>
								<th className="px-4 py-3">Situação</th>
								<th className="px-4 py-3">Expira em</th>
							</tr>
						</thead>
						<tbody>
							{rows.map((row) => {
								const expiredActive = row.status === 'active' && new Date(row.expiresAt).getTime() <= now;
								return (
									<tr key={row.id} className="border-b border-outline-variant/10 last:border-0">
										<td className="px-4 py-3 font-medium text-on-surface">{row.giftTitle}</td>
										<td className="px-4 py-3 text-on-surface-variant">{row.guestName || '—'}</td>
										<td className="px-4 py-3 text-on-surface-variant">{row.quantity}</td>
										<td className="px-4 py-3">
											<span className={`rounded px-2 py-0.5 text-body-xs ${expiredActive ? 'bg-tertiary-fixed/10 text-primary' : 'bg-surface-container-high text-on-surface-variant'}`}>
												{expiredActive ? 'Ativa — prazo vencido' : RESERVATION_STATUS_LABELS[row.status as keyof typeof RESERVATION_STATUS_LABELS] ?? row.status}
											</span>
										</td>
										<td className="px-4 py-3 text-on-surface-variant">
											<span className="inline-flex items-center gap-1"><CalendarClock size={13} aria-hidden /> {fmt(row.expiresAt)}</span>
										</td>
									</tr>
								);
							})}
						</tbody>
					</table>
				</div>
			)}
		</div>
	);
}