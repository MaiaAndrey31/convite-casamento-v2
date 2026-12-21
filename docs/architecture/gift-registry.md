# Arquitetura — Lista de Presentes Inteligente (PROPOSTA)

> **Status: PROPOSTA APROVADA pelo dono (D1–D4).** Implementação dos blocos
> 04.3–04.5 concluída; ver §16 (notas de implementação).
> Nenhuma credencial real ou dado pessoal é registrado aqui.

## 1. Visão geral e escopo

Módulo que permite aos noivos cadastrar presentes (com link de loja externa) e
aos convidados **declarar** reservas e compras feitas por conta própria, em lojas
externas. **Não é e-commerce**: sem pagamento, sem checkout, sem validação
bancária, sem integração com lojas. A "compra" registrada é uma **declaração do
convidado**, nunca uma verificação financeira.

- **Dentro do escopo da fundação (ETAPA 04)**: domínio, schemas, repositórios,
  serviços, disponibilidade, concorrência, expiração, idempotência, segurança,
  configurações e testes comportamentais.
- **Fora do escopo (próximas etapas)**: extração de metadados (05), UI admin (06),
  UI pública (07), modais (08), produção (10).

## 2. Auditoria arquitetural (04.1) — padrões existentes reutilizados

| Padrão | Onde | Reuso no módulo de presentes |
|---|---|---|
| Repositórios isolando acesso a dados | `src/lib/repositories/*.repository.ts` | `gift-*.repository.ts` (mesma convenção) |
| Admin SDK sempre via `await import('@/lib/firebase/admin')` | todos os repositórios/actions | idêntico |
| Transações Firestore para consistência | `tables.repository.ts` (assignGroup: leitura + checagem + escrita na `runTransaction`) | mesma estratégia para reservas/compras |
| Schemas Zod compartilhados client+server | `src/lib/validators/rsvp.schema.ts` | `src/lib/gifts/schemas.ts` (Zod 3.25) |
| DTOs de serialização (nada de Timestamp bruto em Client) | `src/lib/server/dto.ts`, `firestore-serializer.ts` | `GiftDTO` público e administrativo distintos |
| Erros como código em string (`TABLE_FULL`, `ALREADY_ASSIGNED:x`) | repositórios/actions | erros tipados com `code` (classe `GiftDomainError`) |
| Autorização admin | `requireAdminSession()` em toda action sensível | idêntico; Admin SDK ignora Rules → autorização explícita no servidor |
| Identidade do convidado | token → `validateInvitation` (server-side); nunca confiar em ID do cliente | idêntico para reservas/compras |
| Auditoria | subcoleção `events/{id}/auditLogs` (tables, guests, specials) | `gift.*` no mesmo formato |
| Configurações do evento | `save-event-settings.action.ts` + `EventSettingsDTO` | bloco `giftRegistry` opcional |
| Revalidação | `revalidatePath('/admin/...')` pós-escrita | mesmas rotas + futuras `/presentes` |
| Testes | Vitest, mocks控制 de `adminDb`, integração transacional pendente de emulator (`describe.skip`, 12 skips em `validator-checkin.repository.test.ts`) | testes de concorrência contra **emulador real** (nova infraestrutura de teste) |

**Baseline registrada (ETAPA 03)**: 274 aprovados / **12 ignorados** — todos os
12 são placeholders `describe.skip` de integração transacional do check-in que
exigem emulador (motivo documentado no próprio arquivo; não serão removidos).

## 3. Modelo de dados

```text
events/{eventId}
    gifts/{giftId}                 ← catálogo (Admin cria/edita)
    giftCategories/{categoryId}    ← categorias gerenciáveis
    giftReservations/{reservationId}  ← declarações de reserva (convidado)
    giftPurchases/{purchaseId}     ← declarações de compra (convidado ou admin)
```

Sem coleções globais. **Sem `giftControl` dedicado** (ver decisão D1, seção 12).
Todo documento carrega `eventId` (isolamento por evento; consultas sempre
escopadas).

### 3.1 Gift

| Campo | Tipo | Notas |
|---|---|---|
| `title` | string (1–120) | obrigatório |
| `description` | string ≤ 2000 | opcional |
| `productUrl` | string URL | link da loja; **validado como URL http(s) sem tocar a rede** |
| `canonicalUrl` | string URL \| null | preenchido pela extração (ETAPA 05) |
| `imageUrl` / `additionalImages` | string[] | upload via rota existente `/api/admin/uploads` |
| `storeName` / `storeDomain` | string | derivado de `productUrl` no cadastro |
| `categoryId` | string | FK para `giftCategories` |
| `estimatedPriceInCents` | number inteiro ≥ 0 \| **ausente/null** | **preço desconhecido = campo ausente, nunca 0** |
| `currency` | `'BRL'` (default) | junto do preço |
| `desiredQuantity` | int 1–99 | alterável só via action transacional |
| `publicationStatus` | `'draft' \| 'published' \| 'archived'` | ciclo de publicação |
| `featured` | boolean | destaque |
| `sortOrder` | int | ordenação manual |
| `metadataSource` / `metadataFetchedAt` | string \| null | reservado p/ ETAPA 05 |
| `version` | int ≥ 0 | **NOVO** — ponto de contenção transacional (D1) |
| `createdAt`/`updatedAt`/`archivedAt` | Timestamp | server-side |
| `createdBy`/`updatedBy` | uid | auditoria |

### 3.2 GiftCategory

`id`, `name`, `slug` (único por evento), `description`, `icon`, `sortOrder`,
`active`, `createdAt`, `updatedAt`. Categorias vivem no Firestore, não em código.

### 3.3 GiftReservation

`giftId`, `invitationId` (**resolvido no servidor** via token, nunca do cliente),
`quantity` (int 1–N), `status`, `createdAt`, `expiresAt` (**Timestamp do
servidor**, calculado na transação: `now + reservationDurationMinutes`),
`updatedAt`, `cancelledAt`, `convertedAt`, `idempotencyKey`.

Estados: `active → cancelled` | `active → converted`. `expired` **não é gravado
por leitura**: expiração é calculada por `expiresAt < now`; o status
`'expired'` pode ser gravado depois por reconciliação (nunca em GET/leitura).

### 3.4 GiftPurchase

`giftId`, `reservationId?`, `invitationId?` (ausente se `source: 'admin'`),
`quantity`, `reportedProductUrl` (o link que o convidado comprou de fato — pode
não ser o link sugerido), `reportedCanonicalUrl?` (ETAPA 05),
`productMatchStatus`, `status`, `notes` (admin), `createdAt`, `updatedAt`,
`acknowledgedAt?`, `receivedAt?`, `cancelledAt?`, `idempotencyKey`, `source`.

Estados: `reported → acknowledged → received`; qualquer não-received →
`cancelled` (permanece rastreável). `productMatchStatus`:
`unverified` (default do convidado) | `matched` | `probable` | `needs_review` |
`mismatch` — classification só na ETAPA 05. `acknowledged`/`received` são
**ações administrativas**, não verificação de pagamento.

## 4. Máquina de estados

```text
Gift.publicationStatus:   draft → published ⇄ archived
                           (arquivar preserva histórico; reservas ativas
                            permanecem válidas até expiresAt)

GiftReservation.status:    active ──cancelar──▶ cancelled
                           active ──converter (transação)──▶ converted
                           active (expiresAt<now) ─[reconciliação]─▶ expired
                           (expired nunca converte automaticamente)

GiftPurchase.status:       reported ─ack─▶ acknowledged ─recv─▶ received
                           reported|acknowledged ─cancel─▶ cancelled
```

Transições inválidas lançam `GIFT_INVALID_TRANSITION`. Cancelamento repetido é
**no-op idempotente** (retorna o registro existente); conversão repetida idem.

## 5. Regras de disponibilidade (fonte única)

Módulo puro `src/lib/gifts/availability.ts` — usado por painel, lista pública,
actions e indicadores (nenhum cálculo duplicado):

```text
reservasAtivas   = reservas do gift com status 'active' E expiresAt > agora
comprasValidas   = compras com status em {reported, acknowledged, received}
disponivel       = desiredQuantity − comprasValidas − reservasAtivas   (≥ 0)

derivedAvailability:
  comprasValidas ≥ desired            → 'fully_fulfilled'  (some da lista pública
                                                            quando hideFullyPurchased)
  disponivel = 0                      → 'fully_reserved'
  0 < disponivel < desired            → 'partially_fulfilled' se há compras,
                                         senão 'partially_reserved'
  resto                               → 'available'
```

Invariantes:
- **I1** disponibilidade jamais negativa (transação lança `AVAILABILITY_EXHAUSTED`).
- **I2** uma unidade nunca é reservada e comprada ao mesmo tempo (conversão é
  transação única que move a unidade de reserva→compra).
- **I3** `desiredQuantity` nunca é reduzida abaixo de `comprasValidas +
  reservasAtivas` sem fluxo administrativo explícito de resolução
  (`adminResolveQuantity` — cancela reservas ou cancela compras, auditado).
- **I4** preço desconhecido ≠ 0 (campo ausente; UI oculta preço se
  `showEstimatedPrices=false` ou preço ausente).

## 6. Concorrência — estratégia transacional (decisão D1)

**Ponto de contenção: o próprio documento `gifts/{giftId}`, via campo
`version` (inteiro monotônico).** Descartada a coleção `giftControl` dedicada
(o roadmap antigo a propôs) — ver seção 12.

Toda operação que altera disponibilidade (reservar, cancelar, converter, comprar,
compra admin, cancelar compra, alterar quantidade, reconciliar) roda em
`adminDb.runTransaction` com o mesmo esqueleto:

```text
1. tx.get(giftRef)                      // leitura obrigatória (contenção)
2. valida publicationStatus/permissões
3. tx.get(reserva determinística)       // replay de idempotência (§8)
4. tx.query(reservas ativas do gift)    // índices §10
   tx.query(compras válidas do gift)
   → calcula disponibilidade (availability.ts)
5. valida regra da operação (I1–I3)
6. escreve docs da operação + bump gift.version
7. (fora da tx) auditLogs + revalidatePath
```

Por que funciona: duas transações concorrentes sobre o **mesmo gift** leem e
escrevem o mesmo documento `gifts/{giftId}` → o Firestore detecta conflito e
**retry** a transação perdedora, que reavalia a disponibilidade com os dados
já atualizados (exigência do §9 do briefing: reavaliação após conflito).
Presentes diferentes não contendem entre si (contenção por documento, não
global). Nenhum efeito colateral externo (e-mail, fetch, audit) dentro do
callback — auditoria é escrita posterior e idempotente por `opId`.

## 7. Expiração de reservas

- `expiresAt = adminDb.Timestamp.now() + reservationDurationMinutes` —
  **Timestamp do servidor** calculado dentro da transação (nunca do cliente).
- Disponibilidade **desconta expiradas por consulta** (`expiresAt > agora`):
  reserva expirada deixa de consumir unidade imediatamente, mesmo com o doc no
  banco — sem cron, sem TTL, sem contador.
- Expiração durante transação: o `tx.query` usa o `now` da própria transação →
  resultado determinístico.
- Confirmação (conversão) após expiração: `RESERVATION_EXPIRED` (não converte).
- Reserva expirada + outra pessoa já comprometeu a unidade: a conversão falha;
  a unidade não é "roubada" nem convertida retroativamente.
- Reconciliação: ação administrativa opcional (`expired` status) e também
  executada lazy pela primeira transação seguinte sobre o gift; documentos
  permanecem para histórico (limpeza futura é decisão de operação, não da app).

## 8. Idempotência

Chave `idempotencyKey` gerada no formulário (UUID por tentativa de operação) e
**escopo** `(eventId, invitationId, operação)`. O **id do documento é
determinístico**: `sha256(eventId|invitationId|op|key)` → retry com a mesma
chave reencontra o mesmo doc dentro da transação (passo 3 do §6) e devolve o
resultado original **sem consumir disponibilidade de novo**. Chaves diferentes
→ operações distintas; escopo por convidado impede que A use a chave de B
(hash inclui invitationId). Para operações admin: escopo `(eventId, adminUid, op)`.

## 9. Identidade e autorização

- Convidado:身份 resolvida **no servidor** a partir do token do convite
  (`validateInvitation` existente); `invitationId` do cliente é ignorado/rejeitado.
- Reserva/compra **não exige RSVP confirmado** (módulo independente do RSVP).
- Admin: `requireAdminSession()` em toda action administrativa (padrão existente).
- Lista pública sem token: leitura via Client SDK (Rules) quando
  `giftRegistry.enabled`; operações exigem identidade. **Decisão proposta:
  sim, visitantes públicos podem ver** (aguardando confirmação).
- Tokens nunca em DTOs públicos, nunca em URLs de loja, nunca em logs.

## 10. Consultas previstas e índices (mínimos)

| Consulta | Índice composto |
|---|---|
| Reservas ativas de um gift | `giftReservations(giftId ASC, status ASC, expiresAt ASC)` |
| Reserva determinística (id) | sem índice (get direto) |
| Compras válidas de um gift | `giftPurchases(giftId ASC, status ASC)` |
| Gift publicado ordenado | `gifts(publicationStatus ASC, sortOrder ASC)` |
| Gift por categoria | `gifts(categoryId ASC, sortOrder ASC)` |

Adicionados **apenas** esses a `firestore.indexes.json`; validados no emulador.

## 11. Segurança — Rules e exposição

Admin SDK ignora Rules ⇒ autorização explícita no servidor (actions). Rules
atuam como segunda camada para o Client SDK (leitura pública da lista):

```text
gifts / giftCategories:      read: if true;  create/update/delete: if isAdmin()
giftReservations / giftPurchases:
                             read: if isAdmin();  create/update/delete: if false
                             (convidados operam SOMENTE via Server Actions/Admin SDK)
```

DTOs públicos omitem: `invitationId` de terceiros, `notes`, `reportedProductUrl`
de terceiros, `idempotencyKey`, campos de auditoria, `version`, `createdBy`.
Nomes de compradores aparecem apenas no painel admin.

## 12. Configurações do evento (bloco opcional)

Em `events/{eventId}` (documento existente), campo opcional `giftRegistry`:

```text
giftRegistry: {
  enabled: false,                       // DESLIGADO por padrão; evento antigo
  title: '', description: '',           //   continua funcionando sem migrar
  reservationEnabled: true,
  reservationDurationMinutes: 1440,     // 24h (proposta; aprovável)
  hideFullyPurchased: true,
  showEstimatedPrices: true,
  deliveryInstructions: '',
  allowPurchaseWithoutReservation: true,
}
```

Defaults seguros via `getGiftRegistrySettings()` (merge do doc com defaults);
nada de flag sem comportamento implementado na etapa correspondente.

## 13. Divergências identificadas (proposta × padrões do projeto)

1. **`giftControl` dedicado (roadmap antigo) → `version` no próprio gift**:
   menos um documento a manter consistente; mesma garantia de serialização;
   writes apenas em operações de disponibilidade. *Aprovação necessária.*
2. **Módulo `src/lib/gifts/` (proposta do briefing) + repositórios em
   `src/lib/repositories/`**: domínio puro (schemas/availability/state-machine/
   errors/dto) em `src/lib/gifts/`; persistência em `src/lib/repositories/gift-*.
   repository.ts` seguindo a convenção existente — sem segunda arquitetura.
3. **Reserva `status: 'expired'`** da proposta × expiração calculada: status
   gravado só por reconciliação; leitura nunca escreve (exigência §10).
4. **Preço zero**: campo ausente em vez de 0 (invariante I4).
5. **12 skips existentes** são placeholders de emulador do check-in — módulo de
   presentes terá os primeiros testes de concorrência com **emulador real**.

## 14. Testes planejados (fundação)

- **Disponibilidade** (puro, sem mock de transação): matriz §5 (1, N unidades,
  reservas válidas/expiradas/canceladas, compras reported/received/cancelled,
  zero e negativo bloqueado).
- **Máquina de estados**: transições válidas/inválidas, cancelamento repetido,
  conversão repetida, conversão pós-expiração, redução de quantidade (I3).
- **Concorrência** (emulador real, `runTransaction` paralela): dois convidados
  na última unidade; compras simultâneas; reserva × compra direta; cancelamento
  × confirmação; retry; mesma `idempotencyKey`.
- **Segurança**: identidade inválida, reserva de terceiro, manipulação de ids,
  cross-event, mass assignment, action admin sem sessão, DTO público sem
  campos privados.
- **Compatibilidade**: evento sem `giftRegistry`, feature off, RSVP/convites/
  mesas/check-in intactos (baseline 274 testes preservada).

## 15. Dependências das próximas etapas

- ETAPA 05 consome: `canonicalUrl`, `metadataSource`, `metadataFetchedAt`,
  `reportedCanonicalUrl`, `productMatchStatus` (todos já no contrato).
- ETAPA 06/07 consomem: DTOs públicos/admin, `derivedAvailability`, settings.
- Nenhum campo será criado "por garantia" sem consumidor definido.

## 16. Notas de implementação (blocos 04.3–04.5)

Estrutura final:

```text
src/lib/gifts/                      ← domínio puro (types, errors, availability,
  operations/                          state-machine, schemas, settings, idempotency,
                                       dto, mappers, collections, feature-gate,
                                       guest-identity) + operações transacionais
src/lib/repositories/gift-*.repository.ts   ← persistência (catalog, category,
                                              registry, settings, audit)
```

Decisões confirmadas na implementação:

1. **Idempotência reforçada**: a chave do convidado entra na assinatura
   determinística (`sha256(eventId|ator|op|parâmetros canônicos, INCLUINDO a
   chave)`). Mesma chave + mesmos parâmetros → replay do doc original; mesma
   chave + parâmetros diferentes → `IDEMPOTENCY_CONFLICT`. Sem a chave na
   assinatura, duas tentativas com quantidades diferentes colidiriam no MESMO
   id determinístico e a segunda seria um replay silencioso indevido
   (descoberto pelos testes de integração).
2. **Escritas dentro da transação usam SEMPRE `tx.*`**: um helper que chamava
   `ref.update()` (não transacional) causava deadlock contra a própria trava do
   documento — o emulador real expôs o bug (`Transaction lock timeout`).
   Regra: nenhum acesso direto a `DocumentReference` dentro de callback
   transacional.
3. **Disponibilidade nunca armazenada**; `computeAvailability` lança
   `PERSISTENCE_INCONSISTENCY` em vez de limitar (clamp) valores incoerentes.
4. **Compra pós-expiração**: reserva reconciliada (`status: 'expired'` via
   `reconcileReservations`, única via que grava `expired` — D4) permite compra
   com vínculo histórico; sem disponibilidade → `pending_review` (não conta na
   disponibilidade, não cancela nada de terceiros).
5. **Identidade**: operações de convidado nunca confiam em `invitationId` do
   cliente; `resolveGuestIdentity`/`validateInvitation` (token) é a única via.

Infraestrutura de testes de integração (`npm run test:integration`):

- `vitest.integration.config.mts` separado (o config principal EXCLUI
  `*.integration.test.ts` — por isso a suite unitária passou de 325 para 305:
  os 20 testes mockados de check-in `validator-checkin.integration.test.ts`
  passaram a rodar só no config de integração, onde continuam verdes).
- `integration-helpers.ts`: eventos/presentes fictícios isolados por execução
  (`RUN_ID`), `forceExpire`, leituras raw. Nenhum mock de transação.
- 45 testes de integração: 7 cenários de concorrência obrigatórios + 12 de
  ciclo de vida do convidado + 6 administrativos + 20 check-in.

Revisão dos 12 `describe.skip` (`validator-checkin.repository.test.ts`):

- São placeholders de integração transacional do check-in (concorrência,
  idempotência de check-in, estados de RSVP/convite). Requerem emulador e
  fixtures do domínio de check-in, fora do escopo da ETAPA 04.
- **Mantidos como `skip`**, registrados como pendência da ETAPA 09; a
  infraestrutura criada aqui (config separado + helpers + protocolo de
  emulador limpo) é reutilizável para implementá-los.
- A contagem de skips da baseline (12) permanece inalterada.

Regra operacional do emulador descoberta na depuração: execuções do vitest
mortas por timeout deixam transações zumbis que seguram locks do emulador e
degradam as execuções seguintes ("Transaction lock timeout" em docs não
contendidos). Protocolo: reiniciar o emulador entre rodadas suspeitas
(assistente em `%TEMP%\opencode\restart-emulator.ps1`), nunca matar o vitest
no meio de uma transação.

## 17. Integração com a ETAPA 05 (metadados — consumo confirmado)

Contratos do domínio consumidos pela extração (`src/lib/gifts/metadata/`):

1. **Schemas reusados**: a Server Action `importGiftMetadataAction` valida a
   URL com `httpUrl` de `src/lib/gifts/schemas.ts` (ETAPA 04) — nenhuma
   validação paralela.
2. **Campos de metadados** já previstos em §15 (`canonicalUrl`,
   `metadataSource`, `metadataFetchedAt`, `reportedCanonicalUrl`,
   `productMatchStatus`) são os destinos da prévia de importação; a
   persistência efetiva é decisão da ETAPA 06 via `buildMergeProposal`/
   `applyMerge` (merge explícito por campo — campo com origem `admin`
   jamais sobrescrito por extração).
3. **Estados de comparação**: `matchProducts` devolve `GiftProductMatchStatus`
   (matched/probable/needs_review/mismatch/unverified) — mesmo contrato do
   §3.1; nenhum estado novo foi inventado.
4. **Isolamento de disponibilidade**: importação NUNCA toca
   `giftReservations`/`giftPurchases`/`desiredQuantity`/`publicationStatus`
   nem `giftVersion` — comprovado por teste de integração com o emulador
   real (`metadata-extraction.integration.test.ts`, banco intacto após
   importação completa e bloqueada).
5. **Fluxo de compra preservado**: extração é complementar; falha de
   extração não impede `reportPurchase`/reserva, e nenhuma requisição
   externa ocorre dentro de transação Firestore (a extração vive só na
   Server Action, antes de qualquer operação transacional).

