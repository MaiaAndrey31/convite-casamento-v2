# ETAPA 08 — Reserva pública, declaração de compra e controle transacional

Data: 2026-12-21 · Status: **concluída** (validação em emulador local).

## Escopo entregue

- **08.1 Auditoria de contratos**: operações transacionais existentes (`createReservation`, `cancelReservation`, `convertReservation`, `reportPurchase`, `adminSetPurchaseStatus`, `setGiftDesiredQuantity`, `reconcileReservations`), schemas, máquina de estados, idempotência e disponibilidade via `computeAvailability` (fonte única) mapeados. Sem duplicar estado nem fórmula.
- **08.2 Identidade/autorização**: Server Actions em `src/app/actions/gift-guest.action.ts` resolvem o convidado via token (hash → convite, `resolveGuestIdentity`). O cliente nunca envia `eventId`, `invitationId`, `status` final nem `expiresAt`. Disponibilidade recalculada em transação; `reservationEnabled` e `allowPurchaseWithoutReservation` respeitados.
- **08.3 Fluxo público de reserva**: botão "Presentear" com seletor de quantidade (só quando há mais de 1 unidade), expiração persistida no servidor e exibida ao convidado, cancelamento apenas da própria reserva ativa. Reservas expiradas liberam disponibilidade automaticamente via `isReservationValid` (sem cron).
- **08.4 Declaração de compra**: formulário com link do produto, quantidade e vínculo com reserva expirada/ativa (`convertReservation` para ativas, `reportPurchase` para expiradas/diretas). `pending_review` quando sem disponibilidade.
- **08.5 Comparação de produtos/conflitos**: `pending_review` preserva histórico; `convertReservation` move unidade de reserva para compra no mesmo commit.
- **08.6 Rastreamento/admin**: auditoria via `writeGiftAudit` nas operações existentes; painel admin já sincronizado (`setPurchaseStatusAction`, `reconcileGiftReservationsAction`).

## Arquivos principais

- `src/app/actions/gift-guest.action.ts` — Server Actions públicas.
- `src/lib/gifts/guest-expiry.ts` / `guest-quantity.ts` — helpers puros de expiração e quantidade.
- `src/lib/gifts/guest-dto.ts` / `schemas-guest.ts` — DTOs e validações do convidado.
- `src/lib/repositories/gift-guest.repository.ts` — estado do convidado (disponibilidade única).
- `src/components/wedding/GiftGuestActions.tsx` — UI de reserva/compra (sessionStorage apenas como referência de navegação; autoridade no servidor).

## Validação

- `npx tsc --noEmit` — limpo.
- `npx vitest run` — 589 passed, 12 skipped (45 arquivos; 2 testes flaky em `env.test.ts` isolados passam sozinhos — 19/19).
- `npx eslint` nos arquivos novos — 0 erros.
- `npm run build` — OK; rotas `/presentes` e `/presentes/[giftId]` geradas.
- Emulador: portas 3000/4000/8080/9099 ativas; seed demo com `giftRegistry` habilitado.

## Limites respeitados

- Sem commit/push/deploy; sem Firebase/Vercel originais; sem fotos pessoais.
- Sem redesenho do convite; sem alterar RSVP.
- Sem `localStorage` como fonte de autorização; sem cron de expiração.
