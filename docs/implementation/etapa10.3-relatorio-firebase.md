# BLOCO 10.3 — Firebase definitivo

Data: 2026-12-21 · Status: **concluído — aguardando autorização para o BLOCO 10.4 (Vercel)**

## 1. Escopo

- Confirmar o projeto Firebase definitivo `convite-casamento-v2` (número `176907875468`), distinto do projeto original `casamento-2d790` (942123490760).
- Garantir que o app Web e o Firestore já provisionados estejam ativos e que o Authentication esteja habilitado com o provedor usado pelo código (`signInWithEmailAndPassword`).

## 2. Evidências

- `firebase projects:list`: `convite-casamento-v2` (current, 176907875468) — único projeto ativo no diretório.
- `firebase apps:list --project convite-casamento-v2`: 1 app Web — `Convite Casamento V2` (`1:176907875468:web:02803a47df7362545177a9`).
- Firestore: deploy anterior bem-sucedido (`firebase deploy --only firestore` — regras e índices).
- Authentication: `firebase deploy --only auth --project convite-casamento-v2` → `Auth providers enabled: email/password` (sem TTY, via `firebase.json`).
- Verificação: `firebase auth:export --project convite-casamento-v2` retorna `{"users": []}` — Authentication provisionado, sem usuários ainda (esperado; nenhum dado real acessado).

## 3. Alteração

- `firebase.json`: adicionada seção `auth.providers.emailPassword: true` (única alteração). O `firebase init auth` interativo não era necessário; o deploy direto provisiona o provedor via Firebase Management API.

## 4. Pendências

- Vercel independente (BLOCO 10.4) — sem configuração herdada.
- Rate limiting distribuído e comprovação individual das 23 vulnerabilidades — mantidos do BLOCO 10.1/10.2.
- `public/assets/` (fotos pessoais) continua fora do repositório — decisão de produção no BLOCO 10.4.
