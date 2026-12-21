import Link from 'next/link';
import { ExternalLink, Gift as GiftIcon, Heart } from 'lucide-react';
import type { PublicGiftDTO } from '@/lib/gifts/public-dto';
import {
	getPublicAvailabilityLabel,
	getPublicAvailabilitySummary,
	getPublicAvailabilityTone,
} from '@/lib/gifts/public-format';

const TONE_CLASSES: Record<string, string> = {
	available: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
	partial: 'bg-amber-50 text-amber-800 ring-amber-200',
	reserved: 'bg-[#F3E8D2] text-[#7A5A1E] ring-[#D6A45B]/40',
	fulfilled: 'bg-stone-100 text-stone-600 ring-stone-200',
};

export function GiftCard({ gift }: { gift: PublicGiftDTO }) {
	const tone = getPublicAvailabilityTone(gift.availability.derived);
	const summary = getPublicAvailabilitySummary(gift.availability);
	const isAvailable = gift.availability.remaining > 0;

	return (
		<article
			data-gift-card
			className="group flex h-full flex-col overflow-hidden rounded-2xl border border-[#D6A45B]/25 bg-white shadow-[0_10px_30px_rgba(23,37,29,0.06)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_18px_40px_rgba(23,37,29,0.12)] focus-within:ring-2 focus-within:ring-[#D6A45B]"
		>
			<div className="relative aspect-[4/3] overflow-hidden bg-[#F1E7DC]">
				{gift.imageUrl ? (
					// eslint-disable-next-line @next/next/no-img-element
					<img
						src={gift.imageUrl}
						alt=""
						loading="lazy"
						referrerPolicy="no-referrer"
						className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
					/>
				) : (
					<div className="flex h-full w-full items-center justify-center" aria-hidden="true">
						<GiftIcon size={44} strokeWidth={1} className="text-[#D6A45B]/60" />
					</div>
				)}
				<span
					className={`absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] ring-1 ${TONE_CLASSES[tone] ?? TONE_CLASSES.available}`}
				>
					<span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
					{getPublicAvailabilityLabel(gift.availability.derived)}
				</span>
			</div>

			<div className="flex flex-1 flex-col gap-3 p-5">
				<div>
					<h3 className="font-serif text-lg leading-snug text-[#17231D]">
						<Link href={`/presentes/${gift.id}`} className="hover:text-[#8A6A2F] focus:outline-none">
							{gift.title}
						</Link>
					</h3>
					{gift.categoryName && (
						<p className="mt-1 text-[11px] font-medium uppercase tracking-[0.18em] text-[#8A7A5B]">
							{gift.categoryName}
						</p>
					)}
				</div>

				<p className="text-sm leading-6 text-[#5C564C] line-clamp-2">
					{gift.description ?? `Presente da ${gift.storeName}.`}
				</p>

				<div className="mt-auto flex items-end justify-between gap-3 pt-2">
					<div>
						{gift.priceLabel ? (
							<p className="font-serif text-xl text-[#17231D]">{gift.priceLabel}</p>
						) : (
							<p className="text-sm italic text-[#8A7A5B]">Preço sob consulta</p>
						)}
						<p className="mt-1 text-xs text-[#8A7A5B]">{summary}</p>
					</div>
					{gift.featured && (
						<span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#B98A3A]">
							<Heart size={12} aria-hidden="true" /> Destaque
						</span>
					)}
				</div>

				<div className="flex gap-2 pt-1">
					<Link
						href={`/presentes/${gift.id}`}
						className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-[#17231D] px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#FFF8EE] transition hover:bg-[#243A2E] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D6A45B]"
						aria-label={`Ver detalhes de ${gift.title}`}
					>
						Ver detalhes
					</Link>
					{gift.productUrl && isAvailable && (
						<a
							href={gift.productUrl}
							target="_blank"
							rel="noopener noreferrer"
							className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-[#D6A45B]/50 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7A5A1E] transition hover:border-[#D6A45B] hover:bg-[#FFF6E3] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D6A45B]"
							aria-label={`Abrir ${gift.title} na loja ${gift.storeName} (abre em nova aba)`}
						>
							Loja <ExternalLink size={13} aria-hidden="true" />
						</a>
					)}
				</div>
			</div>
		</article>
	);
}
