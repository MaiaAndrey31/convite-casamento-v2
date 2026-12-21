# ETAPA 07 — Lista de Presentes pública integrada ao convite

Data: 2026-12-21 · Status: **concluída** (validação em emulador local).

## Escopo entregue

- **07.1 Auditoria visual/domínio**: convite público mapeado (Hero, Countdown,
  Story, EventDetails, Messages, Closing, DesktopNav, SectionAnimations);
  tokens Playfair Display + DM Sans, verde floresta/champagne preservados.
- **07.2 Contratos públicos**: DTO allowlist (`public-dto.ts`), URLs seguras
  (`public-url.ts`), formatação de preço/disponibilidade (`public-format.ts`),
  filtros/ordenação puros (`public-catalog.ts`).
- **07.3 Integração**: seção pública no convite + rota `/presentes` e
  `/presentes/[giftId]`, navegação (desktop/mobile) e animações GSAP com
  `prefers-reduced-motion`.
- **07.4 Catálogo público**: busca (sem acento), categoria, disponibilidade,
  ordenação (destaque/título/preço/disponibilidade) e paginação client-side
  sobre DTOs já filtrados no servidor.
- **07.5 Detalhes**: página por presente com disponibilidade derivada,
  preço estimado e link externo seguro (`target="_blank" rel="noopener noreferrer"`).
- **07.6 Responsividade/a11y**: grid responsivo, `aria-live` para contagem,
  labels, `aria-pressed`, foco visível, `reduced-motion` respeitado.
- **07.7 Testes e documentação**: ver abaixo.

## Decisões de domínio

- Disponibilidade **sempre** via `computeAvailability` (fonte única):
  `desired − compras válidas − reservas ativas não expiradas`.
  `pending_review`/`cancelled` não contam; `hideFullyPurchased` oculta
  presentes esgotados quando habilitado.
- Preço ausente **nunca** vira zero; `showEstimatedPrices` controla exibição
  e filtros/ordenação (preço oculto não ordena nem filtra).
- Links externos validados (http/https, sem credenciais, sem `javascript:`).
- Sem reservas/compras públicas nesta etapa (ETAPA 08): leitura somente.

## Arquivos principais

- `src/lib/gifts/public-service.ts` — montagem pura do catálogo.
- `src/lib/gifts/public-query.ts` — parse de `q/category/sort/page`.
- `src/lib/repositories/public-gifts.repository.ts` — catálogo público.
- `src/lib/repositories/public-gift-detail.repository.ts` — detalhe.
- `src/components/wedding/GiftCatalogSection.tsx` — seção server.
- `src/components/wedding/GiftCatalogClient.tsx` — busca/filtros/ordenação.
- `src/components/wedding/GiftCard.tsx` — card público.
- `src/app/(public)/presentes/page.tsx` e `[giftId]/page.tsx` — rotas.

## Validação

- `npx tsc --noEmit` — limpo.
- `npx vitest run` — **582 passed, 12 skipped** (43 arquivos).
- `npx eslint .` — 0 erros, 61 avisos pré-existentes.
- `npm run build` — OK; rotas `/presentes` e `/presentes/[giftId]` geradas.
- Emulador: seed + `gift:demo-seed` → `/presentes` retorna 200 com 3
  presentes (featured primeiro, disponibilidade correta); detalhe de
  `demo-gift-fritadeira` mostra "Parcialmente reservado / 1 de 2";
  id inexistente retorna 404.

## Limites respeitados

- Sem commit/push/deploy; sem Firebase/Vercel originais; sem fotos pessoais.
- Sem redesenho do convite; seção só aparece quando `enabled` no evento.
