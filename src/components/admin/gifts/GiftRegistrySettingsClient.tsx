'use client';

/**
 * Configurações da Lista de Presentes (ETAPA 06.6)
 *
 * Todos os campos do bloco giftRegistry (schema compartilhado com o
 * resolvedor da ETAPA 04). Duração de reserva exibida em horas/dias
 * legíveis; o valor enviado é sempre em minutos (1–10080).
 */

import { useState } from 'react';
import { Save, Loader2 } from 'lucide-react';
import { saveGiftRegistrySettingsAction } from '@/app/actions/gift-registry-settings.action';
import type { GiftRegistrySettings } from '@/lib/gifts/settings';

const inputClass = 'w-full rounded-lg border border-outline-variant/20 bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-tertiary-fixed-dim';

function durationLabel(minutes: number): string {
	if (minutes % 1440 === 0) return `${minutes / 1440} dia(s)`;
	if (minutes % 60 === 0) return `${minutes / 60} hora(s)`;
	return `${minutes} minuto(s)`;
}

function Toggle({ id, label, hint, checked, onChange }: { id: string; label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
	return (
		<div className="flex items-start gap-3">
			<input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 h-4 w-4 accent-primary-container" />
			<label htmlFor={id} className="text-body-sm text-on-surface">
				{label}
				{hint && <span className="block text-body-sm text-on-surface-variant">{hint}</span>}
			</label>
		</div>
	);
}

export function GiftRegistrySettingsClient({ settings }: { settings: GiftRegistrySettings }) {
	const [form, setForm] = useState<GiftRegistrySettings>(settings);
	const [saving, setSaving] = useState(false);
	const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

	const set = <K extends keyof GiftRegistrySettings>(key: K, value: GiftRegistrySettings[K]) =>
		setForm((f) => ({ ...f, [key]: value }));

	async function save() {
		setSaving(true);
		setMessage(null);
		const res = await saveGiftRegistrySettingsAction(form as unknown as Record<string, unknown>);
		setSaving(false);
		setMessage(res.success
			? { tone: 'ok', text: 'Configurações salvas.' }
			: { tone: 'error', text: res.error || 'Não foi possível salvar.' });
	}

	return (
		<div className="space-y-space-lg rounded-xl border border-outline-variant/20 bg-surface-container-lowest p-space-lg shadow-sm">
			{message && (
				<p role="status" className={`rounded-lg border px-4 py-2 text-body-sm ${message.tone === 'ok' ? 'border-green-200 bg-green-50 text-green-800' : 'border-error/20 bg-error-container/10 text-error'}`}>
					{message.text}
				</p>
			)}

			<Toggle id="gr-enabled" label="Lista habilitada para os convidados"
				hint="Desligada, o catálogo pode ser preparado sem afetar nenhuma página pública."
				checked={form.enabled} onChange={(v) => set('enabled', v)} />

			<div>
				<label htmlFor="gr-title" className="mb-1 block text-body-sm font-medium text-on-surface">Título da lista</label>
				<input id="gr-title" value={form.title} maxLength={200} onChange={(e) => set('title', e.target.value)} className={inputClass} />
			</div>
			<div>
				<label htmlFor="gr-desc" className="mb-1 block text-body-sm font-medium text-on-surface">Descrição</label>
				<textarea id="gr-desc" rows={2} maxLength={1000} value={form.description} onChange={(e) => set('description', e.target.value)} className={inputClass} />
			</div>

			<Toggle id="gr-res" label="Reservas habilitadas"
				hint="Convidados podem segurar unidades por um tempo limitado."
				checked={form.reservationEnabled} onChange={(v) => set('reservationEnabled', v)} />
			<Toggle id="gr-without" label="Permitir compra sem reserva"
				checked={form.allowPurchaseWithoutReservation} onChange={(v) => set('allowPurchaseWithoutReservation', v)} />

			<div>
				<label htmlFor="gr-dur" className="mb-1 block text-body-sm font-medium text-on-surface">
					Duração da reserva: {durationLabel(form.reservationDurationMinutes)}
				</label>
				<input id="gr-dur" type="number" min={1} max={10080} value={form.reservationDurationMinutes}
					onChange={(e) => set('reservationDurationMinutes', Math.max(1, Math.min(10080, Number(e.target.value) || 1440)))}
					className={`${inputClass} max-w-40`} />
				<p className="mt-1 text-body-sm text-on-surface-variant">Em minutos (1 a 10080 = 7 dias).</p>
			</div>

			<Toggle id="gr-hide" label="Esconder presentes totalmente comprados" checked={form.hideFullyPurchased} onChange={(v) => set('hideFullyPurchased', v)} />
			<Toggle id="gr-prices" label="Mostrar preços estimados" checked={form.showEstimatedPrices} onChange={(v) => set('showEstimatedPrices', v)} />

			<div>
				<label htmlFor="gr-deliv" className="mb-1 block text-body-sm font-medium text-on-surface">Instruções de entrega</label>
				<textarea id="gr-deliv" rows={3} maxLength={2000} value={form.deliveryInstructions} onChange={(e) => set('deliveryInstructions', e.target.value)} className={inputClass} />
			</div>

			<button type="button" onClick={save} disabled={saving}
				className="inline-flex items-center gap-2 rounded-md bg-primary-container px-5 py-2.5 text-label-md uppercase tracking-widest text-tertiary-fixed transition-all hover:bg-secondary disabled:opacity-50">
				{saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Salvar configurações
			</button>
		</div>
	);
}