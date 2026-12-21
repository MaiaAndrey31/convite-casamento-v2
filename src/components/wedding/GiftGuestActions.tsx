'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useInvitationContext } from '@/hooks/useInvitationContext';
import {
	cancelGuestReservationAction,
	convertGuestReservationAction,
	createGuestReservationAction,
	getMyGiftStateAction,
	reportGuestPurchaseAction,
} from '@/app/actions/gift-guest.action';
import { formatExpiryDateTime, formatRemainingMs, getRemainingMs } from '@/lib/gifts/guest-expiry';
import { shouldShowQuantitySelector, validateGuestQuantity } from '@/lib/gifts/guest-quantity';
import type { MyGiftStateDTO } from '@/lib/gifts/guest-dto';

interface Props {
	giftId: string;
}

export function GiftGuestActions({ giftId }: Props) {
	const { token } = useInvitationContext();
	const [state, setState] = useState<MyGiftStateDTO | null>(null);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [quantity, setQuantity] = useState(1);
	const [purchaseUrl, setPurchaseUrl] = useState('');
	const [purchaseNotes, setPurchaseNotes] = useState('');
	const [showPurchaseForm, setShowPurchaseForm] = useState(false);
	const [busy, setBusy] = useState(false);
	const [now, setNow] = useState(() => Date.now());
	const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

	const load = useCallback(async () => {
		if (!token) {
			setState(null);
			return;
		}
		setLoading(true);
		setError(null);
		const res = await getMyGiftStateAction(token, giftId);
		setLoading(false);
		if (!res.success || !res.data) {
			setError(res.error ?? 'Não foi possível carregar seu presente.');
			setState(null);
			return;
		}
		setState(res.data as MyGiftStateDTO);
	}, [token, giftId]);

	useEffect(() => {
		void load();
	}, [load]);

	useEffect(() => {
		if (!state) return;
		timerRef.current = setInterval(() => setNow(Date.now()), 1000);
		return () => {
			if (timerRef.current) clearInterval(timerRef.current);
		};
	}, [state]);

	const activeReservations = state?.reservations.filter((r) => r.isActive) ?? [];
	const expiredReservations = state?.reservations.filter((r) => !r.isActive) ?? [];
	const remaining = state?.availability.remaining ?? 0;
	const showQuantity = shouldShowQuantitySelector(remaining);
	const maxQuantity = Math.max(1, remaining);

	const handleReserve = async () => {
		if (!token) return;
		const validation = validateGuestQuantity(quantity, remaining);
		if (!validation.ok) {
			setError(validation.error ?? 'Quantidade inválida.');
			return;
		}
		setBusy(true);
		setError(null);
		const res = await createGuestReservationAction(token, {
			giftId,
			quantity: validation.quantity!,
			idempotencyKey: crypto.randomUUID(),
		});
		setBusy(false);
		if (!res.success) {
			setError(res.error ?? 'Não foi possível reservar.');
			return;
		}
		setState(res.data as MyGiftStateDTO);
	};

	const handleCancel = async () => {
		if (!token) return;
		setBusy(true);
		setError(null);
		const res = await cancelGuestReservationAction(token, { giftId, idempotencyKey: crypto.randomUUID() });
		setBusy(false);
		if (!res.success) {
			setError(res.error ?? 'Não foi possível cancelar.');
			return;
		}
		setState(res.data as MyGiftStateDTO);
	};

	const handleReportPurchase = async () => {
		if (!token) return;
		const validation = validateGuestQuantity(quantity, remaining + (activeReservations[0]?.quantity ?? 0));
		if (!validation.ok) {
			setError(validation.error ?? 'Quantidade inválida.');
			return;
		}
		setBusy(true);
		setError(null);
		const active = activeReservations[0];
		const res = active
			? await convertGuestReservationAction(token, {
					giftId,
					reservationId: active.id,
					reportedProductUrl: purchaseUrl || undefined,
					notes: purchaseNotes || undefined,
					idempotencyKey: crypto.randomUUID(),
				})
			: await reportGuestPurchaseAction(token, {
					giftId,
					quantity: validation.quantity!,
					reportedProductUrl: purchaseUrl,
					notes: purchaseNotes || undefined,
					idempotencyKey: crypto.randomUUID(),
				});
		setBusy(false);
		if (!res.success) {
			setError(res.error ?? 'Não foi possível registrar a compra.');
			return;
		}
		setShowPurchaseForm(false);
		setPurchaseUrl('');
		setPurchaseNotes('');
		setState(res.data as MyGiftStateDTO);
	};

	if (!token) {
		return (
			<div className="mt-8 rounded-2xl border border-[#D6A45B]/40 bg-[#FFF6E3] px-5 py-4 text-sm text-[#5C4A22]">
				<p className="font-semibold">Para reservar, abra seu convite pessoal.</p>
				<p className="mt-1">O link do seu convite mantém sua identidade segura — sem senha e sem cadastro.</p>
			</div>
		);
	}

	if (loading && !state) {
		return <p className="mt-8 text-sm text-[#8A7A5B]" aria-live="polite">Carregando seus presentes…</p>;
	}

	return (
		<div className="mt-8 space-y-4" aria-live="polite">
			{error && (
				<p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
					{error}
				</p>
			)}

			{activeReservations.map((r) => (
				<div key={r.id} className="rounded-2xl border border-[#D6A45B]/50 bg-[#FFF6E3] px-5 py-4">
					<p className="text-sm font-semibold text-[#17231D]">
						Você reservou {r.quantity} {r.quantity === 1 ? 'unidade' : 'unidades'} deste presente.
					</p>
					<p className="mt-1 text-sm text-[#5C4A22]">
						Expira em {formatExpiryDateTime(r.expiresAt)} —{' '}
						<span aria-live="off">
							{formatRemainingMs(getRemainingMs(r.expiresAt, new Date(now)))}
						</span>
					</p>
					<div className="mt-3 flex flex-wrap gap-2">
						<button
							type="button"
							disabled={busy}
							onClick={() => setShowPurchaseForm(true)}
							className="rounded-full bg-[#17231D] px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-white disabled:opacity-50"
						>
							Já comprei
						</button>
						<button
							type="button"
							disabled={busy}
							onClick={() => void handleCancel()}
							className="rounded-full border border-[#D6A45B]/60 px-4 py-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7A5A1E] disabled:opacity-50"
						>
							Cancelar reserva
						</button>
					</div>
				</div>
			))}

			{expiredReservations.length > 0 && !activeReservations.length && (
				<div className="rounded-2xl border border-[#D6C9A8] bg-white/70 px-5 py-4 text-sm text-[#5C564C]">
					Sua reserva anterior expirou. Você pode reservar novamente ou informar a compra abaixo.
				</div>
			)}

			{state?.canReserve && !activeReservations.length && (
				<div className="rounded-2xl border border-[#D6C9A8] bg-white/70 px-5 py-4">
					<p className="text-sm font-semibold text-[#17231D]">Presentear</p>
					<p className="mt-1 text-sm text-[#5C564C]">
						{state.reservationDurationMinutes} minutos de reserva — a disponibilidade é confirmada no servidor.
					</p>
					{showQuantity && (
						<label className="mt-3 block text-xs font-semibold uppercase tracking-[0.14em] text-[#7A6A4A]">
							Quantidade
							<select
								value={quantity}
								onChange={(e) => setQuantity(Number(e.target.value))}
								className="mt-1 block w-full rounded-full border border-[#D6C9A8] bg-white px-3 py-2 text-sm text-[#17231D]"
							>
								{Array.from({ length: maxQuantity }, (_, i) => i + 1).map((n) => (
									<option key={n} value={n}>{n}</option>
								))}
							</select>
						</label>
					)}
					<button
						type="button"
						disabled={busy || remaining <= 0}
						onClick={() => void handleReserve()}
						className="mt-3 rounded-full bg-[#17231D] px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-white disabled:opacity-50"
					>
						Presentear
					</button>
				</div>
			)}

			{state?.canReportPurchase && !showPurchaseForm && (
				<button
					type="button"
					disabled={busy}
					onClick={() => setShowPurchaseForm(true)}
					className="rounded-full border border-[#D6A45B]/60 px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7A5A1E] disabled:opacity-50"
				>
					Já comprei este presente
				</button>
			)}

			{showPurchaseForm && (
				<form
					className="rounded-2xl border border-[#D6A45B]/40 bg-white px-5 py-4"
					onSubmit={(e) => { e.preventDefault(); void handleReportPurchase(); }}
				>
					<p className="text-sm font-semibold text-[#17231D]">Informar compra</p>
					<label className="mt-3 block text-xs font-semibold uppercase tracking-[0.14em] text-[#7A6A4A]">
						Link do produto comprado
						<input
							type="url"
							required
							value={purchaseUrl}
							onChange={(e) => setPurchaseUrl(e.target.value)}
							placeholder="https://loja.com/produto"
							className="mt-1 w-full rounded-full border border-[#D6C9A8] px-4 py-2 text-sm"
						/>
					</label>
					<label className="mt-3 block text-xs font-semibold uppercase tracking-[0.14em] text-[#7A6A4A]">
						Observação (opcional)
						<input
							type="text"
							value={purchaseNotes}
							onChange={(e) => setPurchaseNotes(e.target.value)}
							maxLength={1000}
							className="mt-1 w-full rounded-full border border-[#D6C9A8] px-4 py-2 text-sm"
						/>
					</label>
					<div className="mt-4 flex gap-2">
						<button type="submit" disabled={busy} className="rounded-full bg-[#17231D] px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-white disabled:opacity-50">
							Confirmar compra
						</button>
						<button type="button" onClick={() => setShowPurchaseForm(false)} className="rounded-full border border-[#D6C9A8] px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5C564C]">
							Cancelar
						</button>
					</div>
				</form>
			)}
		</div>
	);
}
