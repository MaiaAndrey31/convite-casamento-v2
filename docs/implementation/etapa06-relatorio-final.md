# ETAPA 06 — Painel administrativo da Lista de Presentes: relatório final

Data: 2026-12-19 · Status: **aguardando aprovação do dono** antes da ETAPA 07.
Baseline de entrada: 524 unit + 12 skip, 51 integração, typecheck ✔, lint 0 erros/61 avisos, build ✔.
Baseline de saída: **555 unit + 12 skip, 51 integração, typecheck ✔, lint 0 erros/61 avisos, build ✔**.

## Checklist de entrega (31 itens)

### Rotas e integração com o painel existente

1. ✔ Rota `/admin/presentes` (dashboard + listagem) criada e funcionando com dados do emulador.
2. ✔ Rota `/admin/presentes/novo` (cadastro por importação ou manual).
3. ✔ Rota `/admin/presentes/[giftId]` (edição: dados, quantidade, publicação, metadados).
4. ✔ Rota `/admin/presentes/categorias` (gerenciamento com desativar/reativar).
5. ✔ Rota `/admin/presentes/reservas` (visão geral + reconciliação explícita).
6. ✔ Rota `/admin/presentes/compras` (todas as declarações com ações por estado).
7. ✔ Rota `/admin/presentes/revisoes` (fila: pending_review + needs_review/mismatch).
8. ✔ Rota `/admin/presentes/configuracoes` (bloco giftRegistry completo).
9. ✔ Submenu "Lista de Presentes" no sidebar (ícone Gift, 6 filhos) em `src/app/admin/layout.tsx`.
10. ✔ Design system existente reusado (tokens Tailwind, lucide, Server Components + subcomponentes Client) — nenhum sistema paralelo, nenhuma redesign do painel.
11. ✔ Sem lista pública, sem UI de compra para convidados, sem alteração do convite público.

### Segurança e contratos

12. ✔ Todas as Server Actions exigem `requireAdminSession()` (login com `getAdminSession` nas páginas).
13. ✔ Importação reusa os contratos da ETAPA 05 (`importGiftMetadataAction`, `ImportPreview`, `buildMergeProposal`/`applyMerge`); nenhum extrator novo.
14. ✔ Nenhuma requisição do navegador a lojas externas (extração só pela camada segura 05.2; SSRF bloqueado — verificado no navegador com URL inatingível).
15. ✔ Sem autosave na importação: a prévia só preenche campos VAZIOS do formulário.
16. ✔ Imagens de loja são conteúdo não confiável: `<img>` com `referrerPolicy="no-referrer"` + fallback onerror; sem `next/image` liberando hosts, sem proxy, sem SVG remoto, sem download local.
17. ✔ Duplicados: comparação por `buildCompareKey` (rastreio removido, variante preservada); duplicata não impede, exige confirmação explícita ("Continuar mesmo assim").
18. ✔ Quantidade desejada muda SOMENTE pela transação `setGiftDesiredQuantity` (I3; FEATURE_DISABLED documentado na UI).
19. ✔ Publicação/arquivamento/restauração pela máquina de estados; restaurar exige justificativa (≥5).
20. ✔ Categorias sem exclusão definitiva (desativar é reversível); slug único por evento validado no servidor.
21. ✔ Configurações com schema compartilhado (`giftRegistrySettingsSchema`); desabilitado por padrão; duração 1–10080 min.
22. ✔ Merge de metadados explícito por campo; origens 'admin' nunca pré-marcadas; origens persistidas em `gift.metadataFieldOrigins` (aditivo em types/mappers).
23. ✔ Auditoria gravada: criação, edição, quantidade, publicação, status de compra, reconciliação e configurações.

### Domínio e métricas

24. ✔ Disponibilidade SEMPRE por `computeAvailability` (fonte única); `buildGiftsOverview` é a única agregação do dashboard.
25. ✔ Estimativas rotuladas como estimativas (sem receita); totais de unidades excluem arquivados; moedas incompatíveis não somadas; preço desconhecido ≠ zero (contado à parte).
26. ✔ Reservas ≠ compras; recebidas ⊂ informadas; 'expired' só por reconciliação explícita (D4); pending_review nunca vai direto a 'received' (ações da UI derivadas de `assertPurchaseTransition`).

### Qualidade verificada

27. ✔ Typecheck limpo; lint 0 erros e 61 avisos pré-existentes (nenhum novo); build OK (rotas novas: 6.2/3.6/3.3/2.8 kB).
28. ✔ Unitários: 555 passando + 12 pulados (32 novos: 18 da 06.2, 10 admin-ops-utils, 4 admin-ops-dto). Integração: 51 passando (emulador).
29. ✔ Fluxos visuais validados no navegador (desktop): login → dashboard (métricas/filtros/busca) → cadastro (validação, criação, duplicata, cancelar) → edição (título, quantidade com e sem gate, publicar/arquivar/restaurar) → categorias (criar/editar/desativar/colisão) → reservas (reconciliar expirada) → compras (reconhecer→recebida; cancelar com motivo) → revisões (fila correta) → configurações (salvar, rótulo "7 dia(s)").

### Limites respeitados

30. ✔ Sem commit/push/deploy; sem tocar Firebase/Vercel originais; sem fotos pessoais publicadas; sem scraping em massa; sem bypass de CAPTCHA.
31. ✔ Dados demo apenas no emulador (`scripts/gift-demo-seed.mjs` idempotente, bloqueia credencial real); nada de produção foi criado ou alterado.

## Observações e limitações documentadas

- `brand/model/sku/gtin/variants/storeAvailability` aparecem na prévia de metadados mas não são persistidos (o domínio `Gift` não os suporta; mudança de schema é decisão futura).
- O tipo de auditoria não tem `targetType: 'event'`; configurações usam `'gift'` com comentário no código.
- Nome de convidado nas telas de reservas/compras usa o mapa `invitationId → fullName`; sem documento de convidado, mostra fallback (id/traco) — o seed demo não cria convidados.
- `npm run build` sobrescreve o `.next` do dev server em execução; o padrão adotado foi parar o dev, limpar `.next` e subir de novo (documentado nas sessões).

## Arquivos principais da etapa

- Ações: `src/app/actions/{gift-create,gift-admin-edit,gift-metadata-update,gift-category,gift-admin-ops,gift-registry-settings}.action.ts`
- Módulos puros: `src/lib/gifts/{admin-metrics,admin-dto,admin-list-utils,admin-ops-utils,admin-ops-dto}.ts` (+ testes)
- Componentes: `src/components/admin/gifts/{GiftMetricsCards,GiftsTable,GiftsListClient,GiftBadges,GiftImportPanel,GiftCreateClient,GiftEditClient,GiftMetadataUpdateClient,CategoriesClient,ReservationsClient,PurchasesReviewClient,GiftRegistrySettingsClient}.tsx`
- Páginas: `src/app/admin/presentes/{page,novo/page,[giftId]/page,categorias/page,reservas/page,compras/page,revisoes/page,configuracoes/page}.tsx`
- Domínio aditivo: `metadataFieldOrigins` em `types.ts`/`mappers.ts`; schemas de categorias em `schemas.ts`.
- Seed: `scripts/gift-demo-seed.mjs` (npm run gift:demo-seed).