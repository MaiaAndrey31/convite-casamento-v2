import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, ExternalLink, Gift as GiftIcon, Heart } from 'lucide-react';
import { getActiveEvent } from '@/lib/repositories/event.repository';
import { getPublicGiftDetail } from '@/lib/repositories/public-gift-detail.repository';
import { getPublicAvailabilityLabel, getPublicAvailabilitySummary } from '@/lib/gifts/public-format';
import { GiftGuestActions } from '@/components/wedding/GiftGuestActions';

export default async function PublicGiftDetailPage({
	params,
}: {
	params: Promise<{ giftId: string }>;
}) {
	const { giftId } = await params;
	const event = await getActiveEvent();
	if (!event) notFound();

	const detail = await getPublicGiftDetail(event.id, giftId);
	if (!detail) notFound();

	const { gift, settings } = detail;
	const isAvailable = gift.availability.remaining > 0;

	return (
		<main className="bg-[#FFFBF5] px-5 py-16 md:py-24">
			<div className="mx-auto max-w-5xl">
				<Link
					href="/presentes"
					className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#7A5A1E] transition hover:text-[#17231D] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D6A45B]"
				>
					<ArrowLeft size={14} aria-hidden="true" /> Voltar à lista de presentes
				</Link>

				<article className="mt-8 grid gap-8 md:grid-cols-2 md:gap-12">
					<div>
						<div className="relative aspect-[4/3] overflow-hidden rounded-3xl border border-[#D6A45B]/30 bg-[#F1E7DC]">
							{gift.imageUrl ? (
								// eslint-disable-next-line @next/next/no-img-element
								<img
									src={gift.imageUrl}
									alt={gift.title}
									loading="eager"
									referrerPolicy="no-referrer"
									className="h-full w-full object-cover"
								/>
							) : (
								<div className="flex h-full w-full items-center justify-center" aria-hidden="true">
									<GiftIcon size={64} strokeWidth={1} className="text-[#D6A45B]/60" />
								</div>
							)}
						</div>
						{settings.deliveryInstructions && (
							<aside aria-label="Instruções de entrega" className="mt-6 rounded-2xl border border-[#D6A45B]/40 bg-[#FFF6E3] px-5 py-4">
								<p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#7A5A1E]">Como entregar</p>
								<p className="mt-2 text-sm leading-6 text-[#5C4A22]">{settings.deliveryInstructions}</p>
							</aside>
						)}
					</div>

					<div>
						<p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-[#8A6A2F]">Presente sugerido</p>
						<h1 className="mt-3 font-serif text-3xl leading-tight text-[#17231D] md:text-4xl">{gift.title}</h1>
						{gift.categoryName && (
							<p className="mt-2 text-sm font-medium uppercase tracking-[0.14em] text-[#8A7A5B]">{gift.categoryName}</p>
						)}

						<p className="mt-5 text-sm leading-7 text-[#5C564C]">
							{gift.description ?? `Presente da ${gift.storeName}. Sua presença é o maior presente; se quiser nos mimar, este é um dos itens que sonhamos ter.`}
						</p>

						<dl className="mt-6 space-y-3 text-sm">
							<div className="flex justify-between border-b border-[#E8DDC8] pb-3">
								<dt className="text-[#8A7A5B]">Loja</dt>
								<dd className="font-medium text-[#17231D]">{gift.storeName}</dd>
							</div>
							<div className="flex justify-between border-b border-[#E8DDC8] pb-3">
								<dt className="text-[#8A7A5B]">Disponibilidade</dt>
								<dd className="font-medium text-[#17231D]">
									{getPublicAvailabilityLabel(gift.availability.derived)}
									{isAvailable && gift.availability.remaining > 0 && (
										<span className="block text-xs font-normal text-[#8A7A5B]">
											{getPublicAvailabilitySummary(gift.availability)}
										</span>
									)}
								</dd>
							</div>
							{gift.priceLabel && (
								<div className="flex justify-between border-b border-[#E8DDC8] pb-3">
									<dt className="text-[#8A7A5B]">Preço estimado</dt>
									<dd className="font-medium text-[#17231D]">{gift.priceLabel}</dd>
								</div>
							)}
						</dl>

						{gift.productUrl && isAvailable ? (
							<a
								href={gift.productUrl}
								target="_blank"
								rel="noopener noreferrer"
								className="mt-8 inline-flex min-h-12 items-center gap-2 rounded-full bg-[#17231D] px-6 py-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#FFF8EE] transition hover:bg-[#243A2E] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D6A45B]"
								aria-label={`Ver ${gift.title} na loja ${gift.storeName} (abre em nova aba)`}
							>
								Ver na loja <ExternalLink size={14} aria-hidden="true" />
							</a>
						) : (
							<p className="mt-8 inline-flex items-center gap-2 rounded-full bg-[#F1E7DC] px-5 py-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#6B6257]">
								<Heart size={14} aria-hidden="true" /> Já presenteado — obrigado!
							</p>
						)}

						<p className="mt-6 text-xs leading-5 text-[#8A7A5B]">
							Os links abrem a loja em uma nova aba. Você confirma a compra diretamente com a loja.
						</p>

						<GiftGuestActions giftId={gift.id} />
					</div>
				</article>
			</div>
		</main>
	);
}
