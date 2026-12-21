/**
 * Badges de estado — Lista de Presentes (ETAPA 06.2)
 *
 * Estados que NÃO dependem só de cor: texto explícito + ícone
 * (acessibilidade, §39 do briefing). Tokens do painel existente.
 */

import { CheckCircle, FileEdit, Archive, CircleCheckBig, Hourglass, PackageCheck, CalendarClock } from 'lucide-react';
import type { ComponentType } from 'react';

type IconType = ComponentType<{ size?: number; className?: string }>;

interface BadgeDef {
	label: string;
	icon: IconType;
	className: string;
}

export const PUBLICATION_BADGES: Record<string, BadgeDef> = {
	published: { label: 'Publicado', icon: CheckCircle, className: 'border-green-200 bg-green-50 text-green-800' },
	draft: { label: 'Rascunho', icon: FileEdit, className: 'border-outline-variant/20 bg-surface-container-high text-on-surface-variant' },
	archived: { label: 'Arquivado', icon: Archive, className: 'border-outline-variant/20 bg-surface-container-low text-on-surface-variant' },
};

export const DERIVED_BADGES: Record<string, BadgeDef> = {
	available: { label: 'Disponível', icon: CircleCheckBig, className: 'border-green-200 bg-green-50 text-green-800' },
	partially_reserved: { label: 'Parcial reservado', icon: Hourglass, className: 'border-tertiary-fixed/40 bg-tertiary-fixed/10 text-primary' },
	partially_fulfilled: { label: 'Parcialmente comprado', icon: PackageCheck, className: 'border-secondary-container bg-secondary-container/30 text-primary' },
	fully_reserved: { label: 'Totalmente reservado', icon: CalendarClock, className: 'border-tertiary-fixed/40 bg-tertiary-fixed/10 text-primary' },
	fully_fulfilled: { label: 'Totalmente comprado', icon: PackageCheck, className: 'border-green-200 bg-green-50 text-green-800' },
};

export function StatusBadge({ def, size = 14 }: { def: BadgeDef; size?: number }) {
	const Icon = def.icon;
	return (
		<span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-body-sm font-medium ${def.className}`}>
			<Icon size={size} />
			{def.label}
		</span>
	);
}