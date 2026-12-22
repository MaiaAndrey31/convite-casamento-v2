# BLOCO 10.4 — Vercel independente e homologação

Data: 2026-12-22 — Status: **concluído (homologação remota com dados fictícios)**

## 1. Escopo

- Confirmar Firebase definitivo `convite-casamento-v2` (176907875468, nam5, Standard).
- Criar projeto Vercel independente `convite-casamento-v2` (prj_SjFGGmVlm2WvDo9CcWq1NPQWBvvc), sem herdar configuração.
- Configurar variáveis de ambiente, deploy de produção e seed fictício.

## 2. Evidências

- `firebase projects:list`: `convite-casamento-v2` (current, 176907875468) — único projeto ativo.
- `firebase apps:list`: 1 app Web `1:176907875468:web:02803a47df7362545177a9`.
- Firestore: `(default)` STANDARD/native `nam5`, rules e indexes deployados (`firebase deploy --only firestore`).
- Auth: `firebase auth:export` retorna 1 conta após seed (admin homologação).
- Vercel: `vercel link --project convite-casamento-v2` → `prj_SjFGGmVlm2WvDo9CcWq1NPQWBvvc`, org `team_wg4H5piucpsJH9AH8zRjasDR`.
- Deploy: `dpl_9Zf5wMn7ysxGn2fDUyddEriYV5LA` — Ready, Production.
- URL: https://convite-casamento-v2.vercel.app — HTTP 200.
- Rotas testadas: `/` (200), `/admin/login` (200), `/presentes` (200), `/convite/homolog-token-0001` (200).

## 3. Variáveis de ambiente (sem segredos no repo)

- `NEXT_PUBLIC_USE_EMULATOR=false`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID=convite-casamento-v2`, `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`, `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID`, `NEXT_PUBLIC_EVENT_ID=homologacao-v2`, `NEXT_PUBLIC_SITE_URL=https://convite-casamento-v2.vercel.app`
- `FIREBASE_SERVICE_ACCOUNT_JSON` (secret, production/preview/development)
- `TOKEN_SALT`, `INVITATION_ENCRYPTION_KEY` (secret, production/preview/development)

## 4. Seed de homologação

- Script: `scripts/homolog-seed.mjs` (idempotente, valida project_id, gera admin Auth + documento `admins/{uid}` owner/active, evento `homologacao-v2` com `giftRegistry` habilitado, 2 categorias e 3 presentes fictícios, 1 convite de exemplo).
- Admin: `admin@homologacao-v2.local` / `Homologacao-V2-2026!` (fictício, trocar em produção).
- Nenhum dado real, nenhuma foto pessoal (`public/assets/` continua fora do repo).

## 5. Pendências

- 10.5 Homologação remota — aguardando autorização.
- 10.6 Migração dos dados reais — aguardando autorização.
- 10.7 Ativação definitiva — aguardando autorização.
- 10.8 Monitoramento e encerramento — aguardando autorização.
- Rate limiting distribuído (Firestore) e comprovação individual das 23 vulnerabilidades — mantidos do BLOCO 10.1/10.2.
