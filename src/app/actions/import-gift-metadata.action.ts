'use server';

/**
 * Server Action — Importar Metadados de Presente (PRÉVIA)
 * Bloco 05.4: URL → prévia tipada para revisão do administrador.
 *
 * SEGURANÇA (ordem obrigatória, cf. §16 do briefing):
 * - requireAdminSession() ANTES de qualquer coisa (inclusive cache);
 * - validação de entrada via camada segura 05.2 (validatePublicHttpUrl);
 * - limites de utilização (identidade + domínio) ANTES de tocar a rede;
 * - extração EXCLUSIVAMENTE pela camada segura 05.2 (fetchHtml);
 * - resposta SEM stack traces, HTML bruto ou detalhes de rede;
 * - NUNCA cria presentes, reservas, compras ou altera disponibilidade.
 */

import { z } from 'zod';
import { requireAdminSession } from '@/lib/auth/admin-session';
import { httpUrl } from '@/lib/gifts/schemas';
import { createImportService, ImportRejectedError } from '@/lib/gifts/metadata/import-service';
import type { ApiResponse } from '@/types';
import type { ImportPreview } from '@/lib/gifts/metadata/import-contract';

const importMetadataSchema = z.object({
	url: httpUrl('URL do produto'),
});

export type ImportGiftMetadataResult = ImportPreview;

export async function importGiftMetadataAction(
	formData: Record<string, unknown>,
): Promise<ApiResponse<ImportGiftMetadataResult>> {
	// 1. Sessão administrativa (lança se inválida/expirada).
	let sessionUid: string;
	try {
		const session = await requireAdminSession();
		sessionUid = session.uid;
	} catch {
		return { success: false, error: 'Sessão administrativa inválida ou expirada. Faça login novamente.' };
	}

	// 2. Validação da entrada (reusa schema httpUrl da ETAPA 04).
	const validation = importMetadataSchema.safeParse({ url: formData.url });
	if (!validation.success) {
		return {
			success: false,
			error: validation.error.errors.map((e) => `${e.path.join('.')}: ${e.message}`).join('; '),
		};
	}

	// 3. Serviço com limites por identidade administrativa.
	const service = createImportService({
		authorize: async () => sessionUid,
	});

	try {
		const preview = await service.importUrl(validation.data.url);
		return { success: true, data: preview };
	} catch (e) {
		if (e instanceof ImportRejectedError) {
			return {
				success: false,
				error: e.message,
				data: { status: e.status, warnings: [], extractedAt: new Date().toISOString(), fromCache: false, requiresManualReview: false },
			};
		}
		// Erro inesperado: mensagem genérica, sem stack nem detalhes internos.
		return { success: false, error: 'Não foi possível concluir a importação. Tente novamente.' };
	}
}
