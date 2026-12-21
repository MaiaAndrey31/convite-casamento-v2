'use client';

/**
 * Gerenciamento de Categorias (ETAPA 06.4)
 *
 * - Sem exclusão definitiva: o botão principal de "remover" desativa
 *   (active=false) — reversível e não afeta presentes já vinculados.
 * - Slug único por evento (validado no servidor); preenchimento automático
 *   a partir do nome, editável.
 * - Mesmos schemas compartilhados com a Server Action (sem regra duplicada).
 */

import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Plus, ChevronDown, ChevronUp, Power, Loader2, Tag } from 'lucide-react';
import { giftCategoryCreateSchema } from '@/lib/gifts/schemas';
import { createGiftCategoryAction, updateGiftCategoryAction } from '@/app/actions/gift-category.action';

export interface CategoryRow {
	id: string;
	name: string;
	slug: string;
	description: string;
	icon: string;
	sortOrder: number;
	active: boolean;
	giftCount: number;
}

type FormValues = z.infer<typeof giftCategoryCreateSchema>;

const inputClass = 'w-full rounded-lg border border-outline-variant/20 bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-tertiary-fixed-dim';
const errClass = 'mt-1 text-body-sm text-error';

function slugify(raw: string): string {
	return raw
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 64);
}

export function CategoriesClient({ categories }: { categories: CategoryRow[] }) {
	const [adding, setAdding] = useState(false);
	const [editingId, setEditingId] = useState<string | null>(null);
	const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

	return (
		<div className="space-y-space-lg">
			{message && (
				<p role="status" className={`rounded-lg border px-4 py-2 text-body-sm ${message.tone === 'ok' ? 'border-green-200 bg-green-50 text-green-800' : 'border-error/20 bg-error-container/10 text-error'}`}>
					{message.text}
				</p>
			)}

			<div className="flex items-center justify-between">
				<h2 className="text-headline-sm text-primary">Categorias ({categories.length})</h2>
				<button type="button" onClick={() => setAdding((v) => !v)} aria-expanded={adding}
					className="inline-flex items-center gap-2 rounded-md bg-primary-container px-4 py-2 text-label-md uppercase tracking-widest text-tertiary-fixed transition-all hover:bg-secondary">
					<Plus size={15} /> Nova categoria
				</button>
			</div>

			{adding && (
				<CategoryForm
					defaults={{ name: '', slug: '', description: '', icon: '', sortOrder: categories.length, active: true }}
					onDone={(res) => { setAdding(false); setMessage(res); }}
				/>
			)}

			<ul className="space-y-3">
				{categories.map((cat) => (
					<li key={cat.id} className="rounded-xl border border-outline-variant/20 bg-surface-container-lowest p-space-md shadow-sm">
						<div className="flex flex-wrap items-center gap-3">
							<span className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-container-high text-primary"><Tag size={16} /></span>
							<div className="min-w-0 flex-1">
								<p className="font-medium text-on-surface">
									{cat.name}
									{!cat.active && <span className="ml-2 rounded bg-surface-container-high px-2 py-0.5 text-body-xs text-on-surface-variant">inativa</span>}
								</p>
								<p className="text-body-sm text-on-surface-variant">
									{cat.slug} · ordem {cat.sortOrder} · {cat.giftCount} presente(s)
								</p>
								{cat.description && <p className="mt-0.5 text-body-sm text-on-surface-variant">{cat.description}</p>}
							</div>
							<div className="flex items-center gap-2">
								<button type="button" onClick={() => setEditingId(editingId === cat.id ? null : cat.id)} aria-expanded={editingId === cat.id}
									className="inline-flex items-center gap-1 rounded-md border border-outline-variant/30 px-3 py-1.5 text-body-sm text-primary hover:bg-surface-container-low">
									{editingId === cat.id ? <ChevronUp size={14} /> : <ChevronDown size={14} />} Editar
								</button>
								<ToggleActiveButton cat={cat} onDone={setMessage} />
							</div>
						</div>
						{editingId === cat.id && (
							<CategoryForm
								defaults={{ name: cat.name, slug: cat.slug, description: cat.description ?? '', icon: cat.icon ?? '', sortOrder: cat.sortOrder, active: cat.active }}
								categoryId={cat.id}
								onDone={(res) => { setEditingId(null); setMessage(res); }}
							/>
						)}
					</li>
				))}
				{categories.length === 0 && (
					<li className="rounded-xl border border-dashed border-outline-variant/30 p-space-lg text-center text-body-md text-on-surface-variant">
						Nenhuma categoria ainda — crie a primeira para poder cadastrar presentes.
					</li>
				)}
			</ul>
		</div>
	);
}

function ToggleActiveButton({ cat, onDone }: { cat: CategoryRow; onDone: (m: { tone: 'ok' | 'error'; text: string }) => void }) {
	const [busy, setBusy] = useState(false);
	async function toggle() {
		setBusy(true);
		const res = await updateGiftCategoryAction({ categoryId: cat.id, active: !cat.active });
		setBusy(false);
		onDone(res.success
			? { tone: 'ok', text: cat.active ? 'Categoria desativada (presentes vinculados não são afetados).' : 'Categoria reativada.' }
			: { tone: 'error', text: res.error || 'Não foi possível alterar.' });
	}
	return (
		<button type="button" onClick={toggle} disabled={busy} aria-label={cat.active ? `Desativar ${cat.name}` : `Reativar ${cat.name}`}
			className={`inline-flex items-center gap-1 rounded-md border px-3 py-1.5 text-body-sm transition-colors disabled:opacity-50 ${cat.active ? 'border-error/30 text-error hover:bg-error-container/10' : 'border-green-300 text-green-700 hover:bg-green-50'}`}>
			{busy ? <Loader2 size={14} className="animate-spin" /> : <Power size={14} />}
			{cat.active ? 'Desativar' : 'Reativar'}
		</button>
	);
}

function CategoryForm({ defaults, categoryId, onDone }: {
	defaults: FormValues;
	categoryId?: string;
	onDone: (m: { tone: 'ok' | 'error'; text: string }) => void;
}) {
	const [submitting, setSubmitting] = useState(false);
	const { register, handleSubmit, setValue, watch, formState: { errors } } = useForm<FormValues>({
		resolver: zodResolver(giftCategoryCreateSchema),
		defaultValues: defaults,
	});
	const name = watch('name');

	// Slug automático a partir do nome (só na criação): preenche enquanto o
	// slug estiver vazio ou ainda valer o último automático gerado; edições
	// manuais do administrador nunca são sobrescritas.
	const prevAuto = useRef('');
	useEffect(() => {
		if (categoryId) return;
		const auto = slugify(name ?? '');
		const current = watch('slug');
		if (auto && (current === '' || current === prevAuto.current)) {
			prevAuto.current = auto;
			setValue('slug', auto);
		}
	}, [name, categoryId, setValue, watch]);

	const onSubmit = handleSubmit((values) => {
		setSubmitting(true);
		const payload = categoryId ? { ...values, categoryId } : values;
		(categoryId ? updateGiftCategoryAction : createGiftCategoryAction)(payload)
			.then((res) => onDone(res.success
				? { tone: 'ok', text: categoryId ? 'Categoria salva.' : 'Categoria criada.' }
				: { tone: 'error', text: res.error || 'Não foi possível salvar.' }))
			.catch(() => onDone({ tone: 'error', text: 'Falha de comunicação com o servidor.' }))
			.finally(() => setSubmitting(false));
	});

	return (
		<form onSubmit={(e) => { e.preventDefault(); onSubmit(); }} className="mt-4 grid gap-3 border-t border-outline-variant/20 pt-4 sm:grid-cols-2" noValidate>
			<div>
				<label htmlFor="cat-name" className="mb-1 block text-body-sm font-medium text-on-surface">Nome *</label>
				<input id="cat-name" {...register('name')} className={inputClass} aria-invalid={!!errors.name} />
				{errors.name && <p className={errClass}>{errors.name.message}</p>}
			</div>
			<div>
				<label htmlFor="cat-slug" className="mb-1 block text-body-sm font-medium text-on-surface">Identificador (slug) *</label>
				<input id="cat-slug" {...register('slug')} className={inputClass} aria-invalid={!!errors.slug} />
				{errors.slug && <p className={errClass}>{errors.slug.message}</p>}
			</div>
			<div className="sm:col-span-2">
				<label htmlFor="cat-desc" className="mb-1 block text-body-sm font-medium text-on-surface">Descrição</label>
				<input id="cat-desc" {...register('description')} className={inputClass} />
			</div>
			<div>
				<label htmlFor="cat-order" className="mb-1 block text-body-sm font-medium text-on-surface">Ordem de exibição</label>
				<input id="cat-order" type="number" min={0} max={999} {...register('sortOrder')} className={inputClass} />
			</div>
			<div className="flex items-center gap-2">
				<input id="cat-active" type="checkbox" {...register('active')} className="h-4 w-4 accent-primary-container" />
				<label htmlFor="cat-active" className="text-body-sm text-on-surface">Ativa</label>
			</div>
			<div className="sm:col-span-2">
				<button type="submit" disabled={submitting} className="inline-flex items-center gap-2 rounded-md bg-primary-container px-5 py-2 text-label-md uppercase tracking-widest text-tertiary-fixed transition-all hover:bg-secondary disabled:opacity-50">
					{submitting && <Loader2 size={14} className="animate-spin" />} {categoryId ? 'Salvar categoria' : 'Criar categoria'}
				</button>
			</div>
		</form>
	);
}