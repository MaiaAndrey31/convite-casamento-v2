'use client';

/**
 * Edição de Presente — dados básicos, quantidade e publicação (06.3)
 *
 * Separação do domínio (ETAPA 04) respeitada na UI:
 * - campos básicos → updateGiftAction (updateGiftBasic);
 * - quantidade → setGiftQuantityAction (transação I3; nunca envia junto
 *   do formulário básico — desiredQuantity é campo protegido);
 * - publicação → setGiftPublicationAction (máquina de estados; restaurar
 *   exige justificativa).
 */

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Save, Loader2, Archive, RotateCcw, Send } from 'lucide-react';
import { updateGiftAction, setGiftQuantityAction, setGiftPublicationAction } from '@/app/actions/gift-admin-edit.action';
import type { GiftCategory } from '@/lib/gifts/types';
import { GiftMetadataUpdateClient } from './GiftMetadataUpdateClient';

export interface GiftEditData {
	giftId: string;
	title: string;
	description: string | null;
	productUrl: string;
	imageUrl: string | null;
	storeName: string;
	categoryId: string;
	estimatedPriceInCents: number | null;
	desiredQuantity: number;
	featured: boolean;
	sortOrder: number;
	publicationStatus: 'draft' | 'published' | 'archived';
	metadataFetchedAt: string | null;
	metadataFieldOrigins: Record<string, 'imported' | 'admin'> | undefined;
}

const editSchema = z.object({
	title: z.string().trim().min(1, 'Informe o nome do presente').max(120),
	description: z.string().trim().max(2000).optional(),
	productUrl: z.string().trim().url('URL do produto: use https://…').refine((v) => /^https?:\/\//i.test(v), 'Apenas http/https'),
	storeName: z.string().trim().min(1, 'Informe a loja').max(120),
	categoryId: z.string().trim().min(1, 'Escolha uma categoria'),
	imageUrl: z.string().trim().url('URL da imagem inválida').optional().or(z.literal('')),
	priceBRL: z.string().trim().optional(),
	featured: z.boolean(),
	sortOrder: z.coerce.number().int().min(0).max(9999),
});
type EditValues = z.infer<typeof editSchema>;

const priceValidator = {
	validate: (v: string | undefined) => {
		if (!v) return true;
		return !Number.isNaN(parsePriceBrl(v)) ? true : 'Preço inválido (use 1299,90)';
	},
} as const;

function parsePriceBrl(raw: string | undefined): number | null {
	if (!raw) return null;
	const m = raw.replace(/\s/g, '').match(/^(\d{1,9})(?:[.,](\d{1,2}))?$/);
	if (!m) return NaN;
	return Number(m[1]) * 100 + Number(m[2] ?? 0);
}

function priceToBrlField(cents: number | null): string {
	if (cents === null || cents === undefined) return '';
	return (cents / 100).toFixed(2).replace('.', ',');
}

const inputClass = 'w-full rounded-lg border border-outline-variant/20 bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-tertiary-fixed-dim';
const errClass = 'mt-1 text-body-sm text-error';

export function GiftEditClient({ gift, categories }: { gift: GiftEditData; categories: GiftCategory[] }) {
	const router = useRouter();
	const dirty = useRef(false);
	const markDirty = () => { dirty.current = true; };
	const [saving, setSaving] = useState(false);
	const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

	const { register, handleSubmit, formState: { errors } } = useForm<EditValues>({
		resolver: zodResolver(editSchema),
		defaultValues: {
			title: gift.title,
			description: gift.description ?? '',
			productUrl: gift.productUrl,
			storeName: gift.storeName,
			categoryId: gift.categoryId,
			imageUrl: gift.imageUrl ?? '',
			priceBRL: priceToBrlField(gift.estimatedPriceInCents),
			featured: gift.featured,
			sortOrder: gift.sortOrder,
		},
	});

	useEffect(() => {
		const onBeforeUnload = (e: BeforeUnloadEvent) => { if (dirty.current) e.preventDefault(); };
		window.addEventListener('beforeunload', onBeforeUnload);
		return () => window.removeEventListener('beforeunload', onBeforeUnload);
	}, []);

	const onSubmit = handleSubmit((values) => {
		setSaving(true);
		setMessage(null);
		const cents = parsePriceBrl(values.priceBRL);
		updateGiftAction({
			giftId: gift.giftId,
			title: values.title,
			description: values.description || null,
			productUrl: values.productUrl,
			storeName: values.storeName,
			categoryId: values.categoryId,
			imageUrl: values.imageUrl || null,
			estimatedPriceInCents: cents ?? null,
			featured: values.featured,
			sortOrder: values.sortOrder,
		})
			.then((res) => {
				if (res.success) {
					dirty.current = false;
					setMessage({ tone: 'ok', text: 'Alterações salvas.' });
					router.refresh();
				} else {
					setMessage({ tone: 'error', text: res.error || 'Não foi possível salvar.' });
				}
			})
			.catch(() => setMessage({ tone: 'error', text: 'Falha de comunicação com o servidor. Seus dados foram preservados.' }))
			.finally(() => setSaving(false));
	}, () => setMessage({ tone: 'error', text: 'Revise os campos destacados.' }));

	return (
		<div className="space-y-space-lg">
			{message && (
				<p role="status" className={`rounded-lg border px-4 py-2 text-body-sm ${message.tone === 'ok' ? 'border-green-200 bg-green-50 text-green-800' : 'border-error/20 bg-error-container/10 text-error'}`}>
					{message.text}
				</p>
			)}

			<form onSubmit={(e) => { e.preventDefault(); onSubmit(); }} className="space-y-space-lg rounded-xl border border-outline-variant/20 bg-surface-container-lowest p-space-lg shadow-sm" noValidate>
				<h2 className="text-headline-sm text-primary">Dados do presente</h2>
				<div className="grid gap-space-md sm:grid-cols-2">
					<div className="sm:col-span-2">
						<label htmlFor="e-title" className="mb-1 block text-body-sm font-medium text-on-surface">Nome do presente *</label>
						<input id="e-title" {...register('title', { onChange: markDirty })} className={inputClass} aria-invalid={!!errors.title} />
						{errors.title && <p className={errClass}>{errors.title.message}</p>}
					</div>
					<div className="sm:col-span-2">
						<label htmlFor="e-desc" className="mb-1 block text-body-sm font-medium text-on-surface">Descrição</label>
						<textarea id="e-desc" rows={2} {...register('description', { onChange: markDirty })} className={inputClass} />
					</div>
					<div>
						<label htmlFor="e-url" className="mb-1 block text-body-sm font-medium text-on-surface">Link do produto *</label>
						<input id="e-url" type="url" {...register('productUrl', { onChange: markDirty })} className={inputClass} aria-invalid={!!errors.productUrl} />
						{errors.productUrl && <p className={errClass}>{errors.productUrl.message}</p>}
					</div>
					<div>
						<label htmlFor="e-store" className="mb-1 block text-body-sm font-medium text-on-surface">Loja *</label>
						<input id="e-store" {...register('storeName', { onChange: markDirty })} className={inputClass} aria-invalid={!!errors.storeName} />
						{errors.storeName && <p className={errClass}>{errors.storeName.message}</p>}
					</div>
					<div>
						<label htmlFor="e-category" className="mb-1 block text-body-sm font-medium text-on-surface">Categoria *</label>
						<select id="e-category" {...register('categoryId', { onChange: markDirty })} className={inputClass} aria-invalid={!!errors.categoryId}>
							<option value="">Selecione…</option>
							{categories.map((c) => <option key={c.id} value={c.id}>{c.name}{c.active ? '' : ' (inativa)'}</option>)}
						</select>
						{errors.categoryId && <p className={errClass}>{errors.categoryId.message}</p>}
					</div>
					<div>
						<label htmlFor="e-price" className="mb-1 block text-body-sm font-medium text-on-surface">Preço estimado (R$)</label>
						<input id="e-price" inputMode="decimal" placeholder="1299,90" {...register('priceBRL', { ...priceValidator, onChange: markDirty })} className={inputClass} aria-invalid={!!errors.priceBRL} />
						{errors.priceBRL && <p className={errClass}>{errors.priceBRL.message}</p>}
						{gift.estimatedPriceInCents === null && <p className="mt-1 text-body-sm text-on-surface-variant">Sem preço = preço desconhecido (não é zero).</p>}
					</div>
					<div>
						<label htmlFor="e-image" className="mb-1 block text-body-sm font-medium text-on-surface">Imagem (URL)</label>
						<input id="e-image" type="url" {...register('imageUrl', { onChange: markDirty })} className={inputClass} aria-invalid={!!errors.imageUrl} />
						{errors.imageUrl && <p className={errClass}>{errors.imageUrl.message}</p>}
					</div>
					<div>
						<label htmlFor="e-order" className="mb-1 block text-body-sm font-medium text-on-surface">Ordem de exibição</label>
						<input id="e-order" type="number" min={0} max={9999} {...register('sortOrder', { onChange: markDirty })} className={inputClass} />
					</div>
					<div className="flex items-center gap-2">
						<input id="e-featured" type="checkbox" {...register('featured', { onChange: markDirty })} className="h-4 w-4 accent-primary-container" />
						<label htmlFor="e-featured" className="text-body-sm text-on-surface">Destaque</label>
					</div>
				</div>
				<button type="submit" disabled={saving} className="inline-flex items-center gap-2 rounded-md bg-primary-container px-5 py-2.5 text-label-md uppercase tracking-widest text-tertiary-fixed transition-all hover:bg-secondary disabled:opacity-50">
					{saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Salvar alterações
				</button>
			</form>

			<QuantitySection gift={gift} />
			<PublicationSection gift={gift} />
			<GiftMetadataUpdateClient gift={gift} />
		</div>
	);
}

/** Quantidade — SEMPRE via transação (I3); lista precisa estar habilitada. */
function QuantitySection({ gift }: { gift: GiftEditData }) {
	const router = useRouter();
	const [qty, setQty] = useState('');
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState('');

	async function change() {
		const n = Number(qty);
		if (!Number.isInteger(n) || n < 1 || n > 99) {
			setError('Quantidade: inteiro entre 1 e 99.');
			return;
		}
		setBusy(true);
		setError('');
		const res = await setGiftQuantityAction({ giftId: gift.giftId, newQuantity: n });
		setBusy(false);
		if (!res.success) {
			setError(res.error || 'Não foi possível alterar a quantidade.');
			return;
		}
		setQty('');
		router.refresh();
	}

	return (
		<section className="rounded-xl border border-outline-variant/20 bg-surface-container-lowest p-space-lg shadow-sm">
			<h2 className="text-headline-sm text-primary">Quantidade desejada</h2>
			<p className="mt-1 text-body-sm text-on-surface-variant">
				Atual: <strong>{gift.desiredQuantity}</strong>. Reduções abaixo do que já está reservado ou comprado são
				bloqueadas pela transação (regra I3). Exige a lista habilitada.
			</p>
			<div className="mt-3 flex flex-col gap-2 sm:flex-row">
				<input
					type="number" min={1} max={99} value={qty}
					onChange={(e) => setQty(e.target.value)}
					placeholder={`Nova quantidade (atual: ${gift.desiredQuantity})`}
					className={`${inputClass} sm:max-w-56`}
					aria-label="Nova quantidade desejada"
				/>
				<button type="button" onClick={change} disabled={busy || qty.trim() === ''} className="inline-flex items-center gap-2 rounded-md border border-outline-variant/30 px-5 py-2 text-body-sm text-primary transition-colors hover:bg-surface-container-low disabled:opacity-50">
					{busy && <Loader2 size={14} className="animate-spin" />} Alterar
				</button>
			</div>
			{error && <p role="alert" className="mt-2 text-body-sm text-error">{error}</p>}
		</section>
	);
}

/** Publicação — transições da máquina de estados; restaurar exige justificativa. */
function PublicationSection({ gift }: { gift: GiftEditData }) {
	const router = useRouter();
	const [busy, setBusy] = useState<'publish' | 'archive' | 'restore' | null>(null);
	const [reason, setReason] = useState('');
	const [error, setError] = useState('');

	const labels: Record<GiftEditData['publicationStatus'], string> = {
		draft: 'Rascunho', published: 'Publicado', archived: 'Arquivado',
	};

	async function act(action: 'publish' | 'archive' | 'restore') {
		if (action === 'restore' && reason.trim().length < 5) {
			setError('Justificativa de restauração: mínimo de 5 caracteres.');
			return;
		}
		setBusy(action);
		setError('');
		const res = await setGiftPublicationAction({ giftId: gift.giftId, action, ...(action === 'restore' ? { reason: reason.trim() } : {}) });
		setBusy(null);
		if (!res.success) {
			setError(res.error || 'Não foi possível alterar a publicação.');
			return;
		}
		setReason('');
		router.refresh();
	}

	return (
		<section className="rounded-xl border border-outline-variant/20 bg-surface-container-lowest p-space-lg shadow-sm">
			<h2 className="text-headline-sm text-primary">Publicação</h2>
			<p className="mt-1 text-body-sm text-on-surface-variant">Estado atual: <strong>{labels[gift.publicationStatus]}</strong>.</p>
			{error && <p role="alert" className="mt-2 text-body-sm text-error">{error}</p>}
			<div className="mt-3 flex flex-wrap gap-2">
				{gift.publicationStatus === 'draft' && (
					<button type="button" onClick={() => act('publish')} disabled={busy !== null} className="inline-flex items-center gap-2 rounded-md bg-primary-container px-4 py-2 text-body-sm text-tertiary-fixed hover:bg-secondary disabled:opacity-50">
						{busy === 'publish' ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Publicar
					</button>
				)}
				{gift.publicationStatus === 'published' && (
					<button type="button" onClick={() => act('archive')} disabled={busy !== null} className="inline-flex items-center gap-2 rounded-md border border-outline-variant/30 px-4 py-2 text-body-sm text-on-surface-variant hover:text-primary disabled:opacity-50">
						{busy === 'archive' ? <Loader2 size={14} className="animate-spin" /> : <Archive size={14} />} Arquivar
					</button>
				)}
				{gift.publicationStatus === 'archived' && (
					<div className="w-full space-y-2">
						<label htmlFor="restore-reason" className="block text-body-sm font-medium text-on-surface">Justificativa para restaurar (mínimo 5 caracteres)</label>
						<input id="restore-reason" value={reason} onChange={(e) => setReason(e.target.value)} className={inputClass} />
						<button type="button" onClick={() => act('restore')} disabled={busy !== null} className="inline-flex items-center gap-2 rounded-md border border-outline-variant/30 px-4 py-2 text-body-sm text-primary hover:bg-surface-container-low disabled:opacity-50">
							{busy === 'restore' ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={14} />} Restaurar
						</button>
					</div>
				)}
			</div>
		</section>
	);
}