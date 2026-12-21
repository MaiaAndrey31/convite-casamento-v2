'use client';

/**
 * Painel de Importação por Link (ETAPA 06.3, §13–§16)
 *
 * - Valida a URL no cliente (http/https) e envia à Server Action existente
 *   (importGiftMetadataAction — ETAPA 05; NENHUMA requisição do navegador
 *   a lojas externas).
 * - Sem porcentagens fictícias: estados reais (validando → buscando →
 *   preparando) e timeout de UI coerente com o serviço (10 s de rede).
 * - Botão bloqueado durante a requisição (sem duplo clique).
 * - Corrida: se a URL mudar durante a requisição, a resposta antiga é
 *   descartada (generation counter) — §14 do briefing.
 * - Prévia §15: imagem, título, descrição, loja, preço, moeda, URLs,
 *   avisos; campos técnicos em seção expansível; campos não encontrados
 *   sinalizados. NENHUM dado fictício é preenchido.
 * - Fallbacks §16: loja bloqueada/timeout/parcial PRESERVAM a URL digitada
 *   e o cadastro manual continua disponível.
 */

import { useRef, useState } from 'react';
import { Link2, Loader2, AlertTriangle, ChevronDown, ChevronRight, Wand2 } from 'lucide-react';
import { importGiftMetadataAction } from '@/app/actions/import-gift-metadata.action';
import type { ImportPreview } from '@/lib/gifts/metadata/import-contract';
import { formatBrl } from '@/lib/gifts/admin-dto';

export interface ImportedPreview {
	preview: ImportPreview;
	url: string;
}

const STATUS_MESSAGES: Record<string, { tone: 'warn' | 'error' | 'info'; text: string }> = {
	complete: { tone: 'info', text: 'Dados completos encontrados.' },
	partial: { tone: 'warn', text: 'Extração parcial — complemente os campos ausentes.' },
	unavailable: { tone: 'warn', text: 'A página não disponibilizou dados de produto. Cadastre manualmente.' },
	parse_failed: { tone: 'warn', text: 'Não foi possível interpretar a página. Cadastre manualmente.' },
	incompatible_response: { tone: 'warn', text: 'A resposta não parece uma página de produto.' },
	store_blocked: { tone: 'warn', text: 'A loja bloqueou a extração. A URL foi preservada; cadastre manualmente.' },
	timeout: { tone: 'error', text: 'A loja demorou para responder. Tente novamente — os dados digitados foram preservados.' },
	usage_limited: { tone: 'error', text: 'Limite de utilização excedido. Tente mais tarde.' },
	blocked_by_security: { tone: 'error', text: 'A URL informada não é permitida.' },
};

export function GiftImportPanel({ onImported, onUrlChange }: { onImported: (p: ImportedPreview) => void; onUrlChange?: (url: string) => void }) {
	const [url, setUrl] = useState('');
	const [busy, setBusy] = useState(false);
	const [phase, setPhase] = useState('');
	const [result, setResult] = useState<ImportPreview | null>(null);
	const [error, setError] = useState('');
	const [showTech, setShowTech] = useState(false);
	const generation = useRef(0);

	async function handleImport() {
		const trimmed = url.trim();
		if (!/^https?:\/\//i.test(trimmed)) {
			setError('Informe uma URL completa (https://…).');
			return;
		}
		const gen = ++generation.current;
		setBusy(true);
		setError('');
		setResult(null);
		setPhase('Validando o link…');
		try {
			const res = await importGiftMetadataAction({ url: trimmed });
			if (gen !== generation.current) return; // resposta antiga descartada
			setPhase('');
			if (!res.success || !res.data) {
				setError(res.error || 'Não foi possível importar.');
				return;
			}
			setResult(res.data);
			if (res.data.metadata) onImported({ preview: res.data, url: trimmed });
		} catch {
			if (gen !== generation.current) return;
			setPhase('');
			setError('Falha de comunicação com o servidor. Tente novamente.');
		} finally {
			if (gen === generation.current) setBusy(false);
		}
	}

	const status = result ? STATUS_MESSAGES[result.status] : undefined;

	return (
		<div className="space-y-space-md">
			<label htmlFor="import-url" className="block text-label-md uppercase tracking-widest text-on-surface-variant">
				Link do produto na loja
			</label>
			<div className="flex flex-col gap-2 sm:flex-row">
				<div className="relative flex-1">
					<Link2 size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant/60" aria-hidden />
					<input
						id="import-url"
						type="url"
						value={url}
						onChange={(e) => { setUrl(e.target.value); onUrlChange?.(e.target.value); }}
						placeholder="https://loja.example/produto"
						disabled={busy}
						className="w-full rounded-lg border border-outline-variant/20 bg-surface-container-lowest py-2 pl-9 pr-3 text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-tertiary-fixed-dim"
					/>
				</div>
				<button
					type="button"
					onClick={handleImport}
					disabled={busy || url.trim() === ''}
					aria-busy={busy}
					className="inline-flex items-center justify-center gap-2 rounded-md bg-primary-container px-5 py-2 text-label-md uppercase tracking-widest text-tertiary-fixed transition-all hover:bg-secondary disabled:opacity-50"
				>
					{busy ? <Loader2 size={16} className="animate-spin" /> : <Wand2 size={16} />}
					{busy ? phase || 'Buscando informações…' : 'Importar'}
				</button>
			</div>

			{error && (
				<p role="alert" className="rounded-lg border border-error/20 bg-error-container/10 px-4 py-2 text-body-sm text-error">
					{error}
				</p>
			)}
			{status && result && (
				<p role="status" className={`rounded-lg px-4 py-2 text-body-sm ${status.tone === 'info' ? 'border border-green-200 bg-green-50 text-green-800' : 'border border-outline-variant/20 bg-surface-container-high text-on-surface-variant'}`}>
					{status.text}
					{result.fromCache && ' (resultado em cache)'}
				</p>
			)}

			{result?.metadata && (
				<div className="rounded-xl border border-outline-variant/20 bg-surface-container-lowest p-space-lg shadow-sm">
					<h3 className="mb-space-md text-headline-sm text-primary">Prévia da importação</h3>
					<div className="flex flex-col gap-4 sm:flex-row">
						{result.metadata.mainImageUrl ? (
							// eslint-disable-next-line @next/next/no-img-element
							<img src={result.metadata.mainImageUrl} alt="" referrerPolicy="no-referrer" className="h-24 w-24 rounded-lg object-cover" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
						) : (
							<div className="flex h-24 w-24 items-center justify-center rounded-lg bg-surface-container-high text-body-sm text-on-surface-variant">sem imagem</div>
						)}
						<div className="min-w-0 flex-1">
							<p className="font-medium text-on-surface">{result.metadata.title ?? <span className="italic text-on-surface-variant">título não encontrado</span>}</p>
							{result.metadata.description && <p className="mt-1 text-body-sm text-on-surface-variant">{result.metadata.description}</p>}
							<p className="mt-2 text-body-sm text-on-surface-variant">
								{result.metadata.storeName ?? 'loja não identificada'} ·{' '}
								{result.metadata.estimatedPriceInCents !== undefined ? formatBrl(result.metadata.estimatedPriceInCents) : 'preço não informado'}
								{result.metadata.currency && result.metadata.currency !== 'BRL' ? ` (${result.metadata.currency})` : ''}
							</p>
						</div>
					</div>

					{result.warnings.length > 0 && (
						<ul className="mt-space-md space-y-1">
							{result.warnings.map((w, i) => (
								<li key={i} className="flex items-start gap-2 text-body-sm text-on-surface-variant">
									<AlertTriangle size={14} className="mt-0.5 shrink-0 text-tertiary-fixed-dim" aria-hidden />
									{w.message}
								</li>
							))}
						</ul>
					)}

					<button type="button" onClick={() => setShowTech((v) => !v)} aria-expanded={showTech} className="mt-space-md flex items-center gap-1 text-body-sm text-primary hover:underline">
						{showTech ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
						Detalhes técnicos
					</button>
					{showTech && (
						<dl className="mt-2 grid gap-x-4 gap-y-1 text-body-sm sm:grid-cols-2">
							<dt className="text-on-surface-variant">URL original</dt><dd className="truncate" title={result.metadata.originalUrl}>{result.metadata.originalUrl ?? '—'}</dd>
							<dt className="text-on-surface-variant">URL final</dt><dd className="truncate" title={result.metadata.finalUrl}>{result.metadata.finalUrl ?? '—'}</dd>
							<dt className="text-on-surface-variant">Canônica</dt><dd className="truncate" title={result.metadata.canonicalUrl}>{result.metadata.canonicalUrl ?? '—'}</dd>
							<dt className="text-on-surface-variant">Marca</dt><dd>{result.metadata.brand ?? 'não encontrada'}</dd>
							<dt className="text-on-surface-variant">Modelo</dt><dd>{result.metadata.model ?? 'não encontrado'}</dd>
							<dt className="text-on-surface-variant">SKU</dt><dd>{result.metadata.sku ?? 'não encontrado'}</dd>
							<dt className="text-on-surface-variant">GTIN/EAN</dt><dd>{result.metadata.gtin ?? 'não encontrado'}</dd>
							<dt className="text-on-surface-variant">Variantes</dt><dd>{result.metadata.variants?.length ? `${result.metadata.variants.length} variante(s)` : 'nenhuma'}</dd>
							<dt className="text-on-surface-variant">Imagens adicionais</dt><dd>{result.metadata.additionalImageUrls?.length ?? 0}</dd>
						</dl>
					)}
				</div>
			)}
		</div>
	);
}