'use client';

/**
 * Formulário de Novo Presente (ETAPA 06.3, §13/§16/§17/§19)
 *
 * Dois modos: "Importar por link" (painel 05) e "Cadastro manual".
 * - React Hook Form + zodResolver (padrão do projeto); o schema é o MESMO
 *   da Server Action (giftCreateSchema estendido) — nenhuma regra de
 *   domínio duplicada à parte.
 * - §19: falhas de importação/validação/persistência NUNCA limpam campos;
 *   saída acidental com alterações não salvas pedida confirmação
 *   (beforeunload). Sem autosave.
 * - §18 (imagens): a imagem importada é uma URL externa; exibida com
 *   referrerPolicy no-referrer e fallback; a decisão de persistência é
 *   apenas a URL (nenhum download local — sem infraestrutura remota).
 * - §22: duplicatas retornam aviso com o presente existente; "continuar
 *   mesmo assim" reenvia com confirmDuplicate (não impede variantes).
 */

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Save, Send, AlertTriangle, Loader2, Link2, PenLine } from 'lucide-react';
import { createGiftAction } from '@/app/actions/gift-create.action';
import type { DuplicateWarning } from '@/app/actions/gift-create.action';
import { GiftImportPanel, type ImportedPreview } from './GiftImportPanel';
import type { GiftCategory } from '@/lib/gifts/types';

/** Entrada do formulário: preço em reais (texto pt-BR) → centavos no schema. */
const formSchema = z.object({
	title: z.string().trim().min(1, 'Informe o nome do presente').max(120),
	description: z.string().trim().max(2000).optional(),
	productUrl: z.string().trim().url('URL do produto: use https://…').refine((v) => /^https?:\/\//i.test(v), 'Apenas http/https'),
	storeName: z.string().trim().min(1, 'Informe a loja').max(120),
	categoryId: z.string().trim().min(1, 'Escolha uma categoria'),
	imageUrl: z.string().trim().url('URL da imagem inválida').optional().or(z.literal('')),
	priceBRL: z.string().trim().optional(),
	desiredQuantity: z.coerce.number().int('Inteiro entre 1 e 99').min(1).max(99),
	featured: z.boolean(),
	sortOrder: z.coerce.number().int().min(0).max(9999),
});
type FormValues = z.infer<typeof formSchema>;

/** "1299,90" | "1.299,90" | "1299.90" → centavos; vazio = preço desconhecido. */
function parsePriceBrl(raw: string | undefined): number | null {
	if (!raw) return null;
	const m = raw.replace(/\s/g, '').match(/^(\d{1,9})(?:[.,](\d{1,2}))?$/);
	if (!m) return NaN;
	return Number(m[1]) * 100 + Number(m[2] ?? 0);
}

const priceValidator = {
	validate: (v: string | undefined) => {
		if (!v) return true;
		return !Number.isNaN(parsePriceBrl(v)) ? true : 'Preço inválido (use 1299,90)';
	},
} as const;

const inputClass = 'w-full rounded-lg border border-outline-variant/20 bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-tertiary-fixed-dim';
const errClass = 'mt-1 text-body-sm text-error';

export function GiftCreateClient({ categories }: { categories: GiftCategory[] }) {
	const router = useRouter();
	const [mode, setMode] = useState<'import' | 'manual'>('import');
	const [submitting, setSubmitting] = useState(false);
	const [formError, setFormError] = useState('');
	const [duplicate, setDuplicate] = useState<DuplicateWarning | null>(null);
	const confirmDuplicate = useRef(false);
	const dirty = useRef(false);

	const {
		register, handleSubmit, setValue, watch, formState: { errors },
	} = useForm<FormValues>({
		resolver: zodResolver(formSchema),
		defaultValues: { title: '', description: '', productUrl: '', storeName: '', categoryId: '', imageUrl: '', priceBRL: '', desiredQuantity: 1, featured: false, sortOrder: 0 },
	});

	// §19: aviso ao sair com alterações não salvas.
	useEffect(() => {
		const subscription = watch(() => { dirty.current = true; });
		const onBeforeUnload = (e: BeforeUnloadEvent) => { if (dirty.current) { e.preventDefault(); } };
		window.addEventListener('beforeunload', onBeforeUnload);
		return () => {
			window.removeEventListener('beforeunload', onBeforeUnload);
			subscription?.unsubscribe?.();
		};
	}, [watch]);

	function applyImported({ preview }: ImportedPreview) {
		const m = preview.metadata;
		if (!m) return;
		// Preenche SOMENTE campos vazios (nunca sobrescreve o que o admin digitou).
		if (m.title && !watch('title')) setValue('title', m.title);
		if (m.description && !watch('description')) setValue('description', m.description);
		if (m.storeName && !watch('storeName')) setValue('storeName', m.storeName);
		if (m.mainImageUrl && !watch('imageUrl')) setValue('imageUrl', m.mainImageUrl);
		if (m.estimatedPriceInCents !== undefined && !watch('priceBRL')) setValue('priceBRL', (m.estimatedPriceInCents / 100).toFixed(2).replace('.', ','));
		dirty.current = true;
	}

	const [pendingPublish, setPendingPublish] = useState<'draft' | 'publish'>('draft');
	const publishRef = useRef(false);

	const onSubmitWith = handleSubmit((values) => {
		setFormError('');
		setDuplicate(null);
		setSubmitting(true);
		const cents = parsePriceBrl(values.priceBRL);
		createGiftAction({
			title: values.title,
			description: values.description || undefined,
			productUrl: values.productUrl,
			storeName: values.storeName,
			categoryId: values.categoryId,
			imageUrl: values.imageUrl || undefined,
			estimatedPriceInCents: cents ?? null,
			desiredQuantity: values.desiredQuantity,
			featured: values.featured,
			sortOrder: values.sortOrder,
			publish: publishRef.current,
			confirmDuplicate: confirmDuplicate.current,
		})
			.then((res) => {
				if (res.success) {
					dirty.current = false;
					router.push('/admin/presentes');
					router.refresh();
					return;
				}
				const dup = res.data?.duplicateWarning;
				if (dup) setDuplicate(dup);
				else setFormError(res.error || 'Não foi possível salvar.');
			})
			.catch(() => setFormError('Falha de comunicação com o servidor. Seus dados foram preservados.'))
			.finally(() => setSubmitting(false));
	}, () => setFormError('Revise os campos destacados.'));

	function submit(publish: boolean) {
		publishRef.current = publish;
		setPendingPublish(publish ? 'publish' : 'draft');
		void onSubmitWith();
	}

	return (
		<div className="space-y-space-lg">
			{/* Alternância de modo (§13) */}
			<div className="inline-flex rounded-lg border border-outline-variant/20 bg-surface-container-low p-1" role="tablist" aria-label="Modo de cadastro">
				{([['import', 'Importar por link', Link2], ['manual', 'Cadastro manual', PenLine]] as const).map(([value, label, Icon]) => (
					<button key={value} type="button" role="tab" aria-selected={mode === value}
						onClick={() => setMode(value)}
						className={`flex items-center gap-2 rounded-md px-4 py-2 text-body-sm transition-colors ${mode === value ? 'bg-surface-container-lowest font-medium text-primary shadow-sm' : 'text-on-surface-variant hover:text-primary'}`}>
						<Icon size={15} /> {label}
					</button>
				))}
			</div>

			{mode === 'import' ? (
				<GiftImportPanel onImported={applyImported} onUrlChange={(url) => setValue('productUrl', url)} />
			) : (
				<p className="text-body-sm text-on-surface-variant">
					Preencha os campos abaixo. O link do produto continua obrigatório (o domínio não aceita presente sem URL da loja).
				</p>
			)}

			{duplicate && (
				<div role="alert" className="rounded-xl border border-tertiary-fixed/40 bg-tertiary-fixed/10 p-space-lg">
					<p className="flex items-center gap-2 font-medium text-primary"><AlertTriangle size={16} /> Possível duplicado</p>
					<p className="mt-1 text-body-sm text-on-surface-variant">
						Já existe <strong>{duplicate.title}</strong> com esta URL na lista. Revise o presente existente ou continue se for uma variante legítima.
					</p>
					<div className="mt-3 flex flex-wrap gap-2">
						<button type="button" onClick={() => { confirmDuplicate.current = true; submit(pendingPublish === 'publish'); }} disabled={submitting}
							className="rounded-md bg-primary-container px-4 py-2 text-label-md uppercase tracking-widest text-tertiary-fixed disabled:opacity-50">
							Continuar mesmo assim
						</button>
						<a href={`/admin/presentes/${duplicate.giftId}`} className="rounded-md border border-outline-variant/30 px-4 py-2 text-body-sm text-primary hover:bg-surface-container-low">
							Ver o presente existente
						</a>
						<button type="button" onClick={() => setDuplicate(null)} className="rounded-md px-4 py-2 text-body-sm text-on-surface-variant hover:text-primary">
							Cancelar
						</button>
					</div>
				</div>
			)}

			{formError && <p role="alert" className="rounded-lg border border-error/20 bg-error-container/10 px-4 py-2 text-body-sm text-error">{formError}</p>}

			{/* Campos do formulário (§17) */}
			<form onSubmit={(e) => { e.preventDefault(); submit(false); }} className="space-y-space-lg rounded-xl border border-outline-variant/20 bg-surface-container-lowest p-space-lg shadow-sm" noValidate>
				<div className="grid gap-space-md sm:grid-cols-2">
					<div className="sm:col-span-2">
						<label htmlFor="f-title" className="mb-1 block text-body-sm font-medium text-on-surface">Nome do presente *</label>
						<input id="f-title" {...register('title')} className={inputClass} aria-invalid={!!errors.title} />
						{errors.title && <p className={errClass}>{errors.title.message}</p>}
					</div>
					<div className="sm:col-span-2">
						<label htmlFor="f-desc" className="mb-1 block text-body-sm font-medium text-on-surface">Descrição</label>
						<textarea id="f-desc" rows={2} {...register('description')} className={inputClass} aria-invalid={!!errors.description} />
						{errors.description && <p className={errClass}>{errors.description.message}</p>}
					</div>
					<div>
						<label htmlFor="f-url" className="mb-1 block text-body-sm font-medium text-on-surface">Link do produto *</label>
						<input id="f-url" type="url" {...register('productUrl')} className={inputClass} aria-invalid={!!errors.productUrl} />
						{errors.productUrl && <p className={errClass}>{errors.productUrl.message}</p>}
					</div>
					<div>
						<label htmlFor="f-store" className="mb-1 block text-body-sm font-medium text-on-surface">Loja *</label>
						<input id="f-store" {...register('storeName')} className={inputClass} aria-invalid={!!errors.storeName} />
						{errors.storeName && <p className={errClass}>{errors.storeName.message}</p>}
					</div>
					<div>
						<label htmlFor="f-category" className="mb-1 block text-body-sm font-medium text-on-surface">Categoria *</label>
						<select id="f-category" {...register('categoryId')} className={inputClass} aria-invalid={!!errors.categoryId}>
							<option value="">Selecione…</option>
							{categories.filter((c) => c.active).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
						</select>
						{errors.categoryId && <p className={errClass}>{errors.categoryId.message}</p>}
					</div>
					<div>
						<label htmlFor="f-price" className="mb-1 block text-body-sm font-medium text-on-surface">Preço estimado (R$)</label>
						<input id="f-price" inputMode="decimal" placeholder="1299,90" {...register('priceBRL', priceValidator)} className={inputClass} aria-invalid={!!errors.priceBRL} />
						{errors.priceBRL && <p className={errClass}>{errors.priceBRL.message}</p>}
					</div>
					<div>
						<label htmlFor="f-image" className="mb-1 block text-body-sm font-medium text-on-surface">Imagem (URL)</label>
						<input id="f-image" type="url" {...register('imageUrl')} className={inputClass} aria-invalid={!!errors.imageUrl} />
						{errors.imageUrl && <p className={errClass}>{errors.imageUrl.message}</p>}
					</div>
					<div>
						<label htmlFor="f-qty" className="mb-1 block text-body-sm font-medium text-on-surface">Quantidade desejada *</label>
						<input id="f-qty" type="number" min={1} max={99} {...register('desiredQuantity')} className={inputClass} aria-invalid={!!errors.desiredQuantity} />
						{errors.desiredQuantity && <p className={errClass}>{errors.desiredQuantity.message}</p>}
					</div>
					<div>
						<label htmlFor="f-order" className="mb-1 block text-body-sm font-medium text-on-surface">Ordem de exibição</label>
						<input id="f-order" type="number" min={0} max={9999} {...register('sortOrder')} className={inputClass} />
					</div>
					<div className="flex items-center gap-2">
						<input id="f-featured" type="checkbox" {...register('featured')} className="h-4 w-4 accent-primary-container" />
						<label htmlFor="f-featured" className="text-body-sm text-on-surface">Destaque</label>
					</div>
				</div>

				<div className="flex flex-wrap gap-3">
					<button type="button" disabled={submitting} onClick={() => submit(false)}
						className="inline-flex items-center gap-2 rounded-md border border-outline-variant/30 px-5 py-2.5 text-label-md uppercase tracking-widest text-on-surface-variant transition-colors hover:text-primary disabled:opacity-50">
						{submitting && pendingPublish === 'draft' ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Salvar como rascunho
					</button>
					<button type="button" disabled={submitting} onClick={() => submit(true)}
						className="inline-flex items-center gap-2 rounded-md bg-primary-container px-5 py-2.5 text-label-md uppercase tracking-widest text-tertiary-fixed transition-all hover:bg-secondary disabled:opacity-50">
						{submitting && pendingPublish === 'publish' ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />} Publicar
					</button>
				</div>
			</form>
		</div>
	);
}