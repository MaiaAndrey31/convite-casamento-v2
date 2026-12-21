# ETAPA 06 — Bloco 06.1: Auditoria visual e integração estrutural

> Data: 2026-12-18. Nenhum arquivo de interface foi alterado por esta auditoria
> além da entrada de navegação (última seção). Sem redesenho do painel existente.

## 1. Painel administrativo existente (inventariado)

- **Layout**: `src/app/admin/layout.tsx` (Client Component) — sidebar desktop
  fixa (`w-64`, `hidden md:flex`) + header mobile com hamburger + drawer
  lateral (`AdminMobileDrawer`). Conteúdo em `max-w-5xl` centralizado.
- **Navegação**: fonte única `NAV_ITEMS: AdminNavItem[]` no layout (href,
  label, icon Lucide, children). Desktop e drawer consomem a MESMA lista.
  Rota ativa: igualdade + prefixo (`pathname.startsWith(href + '/')`) +
  filhos. Grupo "Check-in" demonstra o padrão de submenu expandido.
- **Componentes existentes**: `AdminLogoutButton`, `AdminMobileDrawer`,
  `GuestActionsMenu` (dropdown de ações por linha — padrão reusável).
  **Não há biblioteca de UI compartilhada** (sem shadcn/radix): cada página
  compõe Tailwind 4 + lucide diretamente.
- **Páginas**: Server Components com `getAdminSession()` + `redirect('/admin/login')`
  no topo; interatividade isolada em sub-componentes Client
  (ex.: `convidados/page.tsx` → `GuestListClient`).
- **Design system (tokens do convite)**: cores `surface`, `surface-container-low/lowest/high`,
  `primary`, `primary-container`, `secondary-container`, `tertiary-fixed`,
  `on-surface(-variant)`, `outline-variant`, `error(-container)`, `green-*`;
  tipografia `text-headline-lg(-mobile)`, `text-body-md/sm`, `text-label-md`
  (uppercase tracking-widest), `text-display-hero-mobile`; espaçamentos
  `p-space-md/lg/xl`, `px-gutter`, `p-gutter-desktop`.
- **Cards de indicador**: grid `sm:2 lg:3 xl:4`, card com ícone em círculo
  colorido + label uppercase + número `tabular-nums` (padrão do dashboard).
- **Formulários**: React Hook Form + Zod (ex.: `configuracoes/config-form.tsx`).
- **Feedback**: sem toast global; páginas usam mensagens inline + reload
  (`router.refresh()` / redirect) — padrão a manter.
- **Autenticação/autorização**: cookie `__session` + middleware;
  `requireAdminSession()` (Server Action) e `getAdminSession()` (páginas).
  `getValidatorSession` é SEPARADO e `getAdminSession` rejeita validador
  (`profile.type !== 'admin'`) — módulo presente usa apenas o primeiro.

## 2. Serviços de domínio disponíveis para reuso (sem duplicar)

| Necessidade | Serviço existente |
|---|---|
| Listar presentes (admin) | `listGiftsAdmin` (1 consulta) |
| Criar/editar/publicar presente | `createGift`, `updateGiftBasic` (FORBIDDEN_FIELDS), `setGiftPublication` (máquina de estados + auditoria) |
| Quantidade desejada | `setGiftDesiredQuantity` (transacional; nunca abaixo do comprometido) |
| Disponibilidade derivada | `getGiftAvailability` / `computeAvailability` (fonte única) |
| Reservas | `cancelReservation`, `convertReservation`, `reconcileReservations` |
| Compras | `reportPurchase`, `adminSetPurchaseStatus` (transacionais) |
| Categorias | `listCategories`, `createCategory`, `updateCategory` |
| Auditoria | `writeGiftAudit` / `listGiftAudit` (gift-audit.repository) |
| Configurações | `getGiftRegistrySettings` + `resolveGiftRegistrySettings` (defaults seguros; salvamento ainda não existe → 06.6) |
| Importação por URL | `importGiftMetadataAction` + `ImportPreview` + `buildMergeProposal`/`applyMerge` (ETAPA 05) |
| Comparação | `matchProducts` (ETAPA 05) |
| Sessão | `requireAdminSession` (todas as novas actions) |

**Lacunas reais identificadas** (serão implementadas no bloco necessário):
1. Listagem de reservas/compras por EVENTO para as telas administrativas
   (hoje só por gift/convite) — nova consulta em repositório, 1 leitura por coleção.
2. Salvar configurações da lista (bloco `giftRegistry` no doc do evento).
3. Busca/filtros/paginação da listagem (em memória sobre `listGiftsAdmin` —
   catálogo de dezenas de itens, sem N+1).

## 3. Rotas planejadas (adaptadas à arquitetura real)

```text
/admin/presentes                 → Dashboard + listagem (indicadores, progresso, filtros, busca)
/admin/presentes/novo            → Cadastro (importar por URL × manual, abas)
/admin/presentes/[giftId]        → Detalhe/edição (inclui atualização de metadados + histórico)
/admin/presentes/categorias       → Gerenciamento de categorias
/admin/presentes/reservas        → Reservas administrativas
/admin/presentes/compras         → Compras informadas + registro administrativo
/admin/presentes/revisoes        → Revisões pendentes (match, conflitos)
/admin/presentes/configuracoes   → Configurações da lista
```

Decisões:
- `/admin/presentes/produtos` **não criado** — duplicaria a listagem do
  dashboard (briefing permite adaptar; "não criar páginas duplicadas").
- Abas (não submenus) para Novo presente: o módulo tem 6 sub-páginas;
  submenu completo poluiria a sidebar. Rota estática vence dinâmica
  (`/admin/presentes/novo` não colide com `[giftId]`).
- Submenu na sidebar para: Categorias, Reservas, Compras, Revisões,
  Configurações (mesmo padrão do grupo Check-in).

## 4. Segurança

- Todas as páginas: `getAdminSession()` → `redirect('/admin/login')`.
- Todas as novas Server Actions: `requireAdminSession()` no início
  (validador de check-in é rejeitado — comprovado por `profile.type`).
- Escopo por evento: `getEventId()` do ambiente; parâmetros do cliente
  nunca confiam em eventId forjado (reusar guard de existing actions).

## 5. Alteração feita nesta auditoria

- `src/app/admin/layout.tsx`: entrada "Lista de Presentes" (ícone `Gift`)
  com filhos (listagem, categorias, reservas, compras, revisões,
  configurações) em `NAV_ITEMS` — desktop e mobile ganham automaticamente.