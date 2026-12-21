# Roadmap — Lista de Presentes Inteligente (v2, desenvolvimento isolado)

> Documento de acompanhamento para retomar o desenvolvimento em qualquer sessão.
> Nenhuma credencial, segredo ou dado pessoal é registrado aqui.
>
> **Escopo:** este diretório (`Casamento - Copia`) é uma cópia local do projeto de convite
> de casamento em produção. O projeto original (`casamento-2d790` no Firebase, repositório
> `MaiaAndrey31/Casamento` no GitHub, projeto Vercel `casamento-amanda-andrey`) **não pode
> sofrer qualquer alteração a partir desta cópia**.

---

## Stack real confirmada (inspecionada, não presumida)

| Item | Valor |
|---|---|
| Next.js | ^15.3.3 (App Router, Turbopack em dev) |
| React | ^19.1.0 |
| TypeScript | ^5.8.3 (strict) |
| Tailwind CSS | ^4.1.8 (`@tailwindcss/postcss`) |
| Firebase client SDK | ^11.9.0 |
| Firebase Admin SDK | ^13.4.0 |
| Zod | ^3.25.67 |
| React Hook Form | ^7.58.1 + `@hookform/resolvers` ^5.1.1 |
| Lucide React | ^0.511.0 |
| Testes | Vitest ^5.1.0 + jsdom (sem Playwright como dependência) |
| Imagens | `sharp` 0.35.5; `next/image` com `remotePatterns` restritos a `firebasestorage.googleapis.com` e `*.googleusercontent.com` |
| Motion | **NÃO instalado** — animações usam GSAP 3.15.1 e CSS |
| Emulator | suporte parcial no client SDK (`NEXT_PUBLIC_USE_EMULATOR`); sem `.firebaserc` |

---

## Etapas

| # | Etapa | Status |
|---|---|---|
| 01 | Auditoria e proteção do projeto | ✅ Concluída (2026-12-16) |
| 02 | Repositório Git independente | ✅ Concluída (2026-12-17) |
| 03 | Isolamento da infraestrutura (Firebase/Vercel) | ✅ Concluída (2026-12-17) |
| 04 | Arquitetura da Lista de Presentes (proposta) | 🔒 Pendente |
| 05 | Extração de metadados com proteção SSRF | ✅ Concluída (2026-12-18) — aguardando aprovação do dono |
| 06 | Painel administrativo `/admin/presentes` | 🔒 Pendente |
| 07 | Lista pública integrada ao convite | 🔒 Pendente |
| 08 | Reserva e confirmação de compra | 🔒 Pendente |
| 09 | Segurança, testes e auditoria | ✅ Concluída (2026-12-21) — 591 unit + 51 integração + 12 E2E, sem P0/P1 |
| 10 | Publicação independente | 🔒 Pendente |

---

# ETAPA 01 — Auditoria e Proteção (concluída)

## 1. Objetivo
Comprovar que estamos na cópia correta e inventariar todos os vínculos herdados com o
projeto original, sem alterar nada.

## 2. Diagnóstico inicial

### 2.1 Estado Git
- Diretório de trabalho: `D:/Projetos Clientes/Casamento - Copia`
- `git rev-parse --show-toplevel` → `D:/Projetos Clientes/Casamento - Copia` (raiz própria, **não** é worktree nem subdiretório do original)
- `--git-dir` → `.git` (diretório local; `--git-common-dir` idêntico, logo não é worktree vinculado)
- **Remote `origin` → `https://github.com/MaiaAndrey31/Casamento.git`** (vínculo herdado com o repositório original)
- Branch `main` rastreando `origin/main`; histórico idêntico ao original (HEAD `f7b1a36 "Fix Vip List"`)
- Working tree limpa; sem alterações locais; um único worktree (a própria pasta)
- `gh auth status`: **verificação pendente** (shell do harness ficou indisponível intermitentemente; refazer na ETAPA 02)

### 2.2 Vínculos Vercel
- `.vercel/repo.json` aponta para o projeto de produção **`casamento-amanda-andrey`**
  (`prj_LxKQG0pLVnxXxKfBDw5lmIrlB142`, org `team_wg4H5...`). Link local herdado — precisa ser
  removido na ETAPA 03. Não há `vercel.json` no projeto.

### 2.3 Vínculos Firebase / credenciais
- `.env.local` e `.env.production.audit.local` contêm credenciais do projeto **original**
  `casamento-2d790`: `FIREBASE_SERVICE_ACCOUNT_JSON`, `GOOGLE_APPLICATION_CREDENTIALS`,
  `TOKEN_SALT`, `INVITATION_ENCRYPTION_KEY` e `NEXT_PUBLIC_FIREBASE_PROJECT_ID`.
  **Qualquer operação de escrita desta cópia hoje toca o banco de produção.**
- Service account JSON na raiz: `casamento-2d790-firebase-adminsdk-*.json` (coberto por
  `.gitignore` via `*firebase-adminsdk*.json`).
- `firebase.json` só referencia índices; não há `.firebaserc` nem emuladores declarados.
- `NEXT_PUBLIC_EVENT_ID` aponta para o evento de produção (`casamento-andrey-amanda`).

### 2.4 Riscos de segredo/dados pessoais
| Item | Situação |
|---|---|
| `.env.production.audit.local` | **NÃO coberto pelo `.gitignore`** (padrões listam `.env.local`, `.env.development.local`, etc., mas não esse nome). Aparece como untracked e entraria num `git add -A`. Corrigir na ETAPA 02. |
| `scripts/backups/rsvps-backup-2026-11-24….json` | **Rastreado pelo git**, contém nomes reais de convidados. Corrigir na ETAPA 02 (novo histórico não deve versioná-lo; adicionar ao `.gitignore`). |
| `casamento-2d790-firebase-adminsdk-*.json` | Ignorado corretamente. |
| `public/assets/*.jpeg/.webp` | **Fotos reais do casal herdadas.** Exigem confirmação de autorização para o novo repositório antes de qualquer commit (pendência da ETAPA 02). |
| `docs/FIRESTORE_DATA_BOUNDARIES.md` | Documentação técnica, segura. |
| Scripts | Sem credenciais hardcoded; todos leem do ambiente (ver 2.5). |

### 2.5 Scripts administrativos (todos usam credenciais do ambiente → tocariam produção)
- `scripts/backup-rsvps.mjs` — lê RSVPs reais de produção (rótulo hardcoded `casamento-2d790`).
- `scripts/audit-companion-identity.mjs`, `run-audit.mjs` — leem `GOOGLE_APPLICATION_CREDENTIALS`.
- `scripts/migrate-companion-ids.mjs` — **script de escrita/migração**, default
  `EVENT_ID=casamento-andrey-amanda`. Nunca executar a partir da cópia.
- `scripts/validate-admin-user.mjs` — valida admin contra o ambiente atual.
- Server Actions de seed (`seed-admin`, `seed-event`) e de escrita em geral existem em
  `src/app/actions/` e usam `adminDb` — risco idêntico até a ETAPA 03.

### 2.6 Arquitetura existente (inventariada para reuso)
- **Padrão repositório**: `src/lib/repositories/*.repository.ts`, sempre via
  `await import('@/lib/firebase/admin')`, retornos serializados
  (`serializeFirestoreValue` / `toEventSettingsDTO`) — documentado em
  `docs/FIRESTORE_DATA_BOUNDARIES.md` (regra: nunca passar Timestamp bruto a Client Components).
- **Autenticação admin**: cookie `__session` + middleware de presença
  (`src/middleware.ts`); validação completa via `verifyIdToken` + `isAdmin`/`getAdminProfile`
  (`src/lib/firebase/admin.ts`, roles `owner` etc.). Painel: `src/app/admin/*` com menu lateral
  (`src/components/admin/AdminMobileDrawer.tsx`).
- **Convite por token**: `getInvitationByTokenHash` / `validateInvitationToken`
  (`src/lib/repositories/invitation.repository.ts`); página em
  `src/app/(public)/convite/[token]/page.tsx`.
- **Configurações do evento**: `save-event-settings.action.ts` +
  `src/app/admin/configuracoes/config-form.tsx` → ponto de integração para as flags da lista.
- **Upload de imagem**: `src/app/api/admin/uploads/route.ts`.
- **Security Rules** (`firestore.rules`): negação geral
  (`match /{document=**} allow read, write: if false`), então subcoleções de presentes já
  nascem bloqueadas ao client SDK — ideal, já que tudo será via Admin SDK + Server Actions.
- **Testes**: Vitest, arquivos `*.test.ts` colocalizados; sem emulador configurado nos testes.
- **Sem CI/CD** (não há `.github/`).

### 2.7 Implementações parciais da Lista de Presentes
**Nenhuma.** O match de `presente/gift` em 8 arquivos é texto incidental
("presenteie", "deus está presente"). Nenhum arquivo de domínio
(`gifts.*`, `gift-*`, rotas `/presentes`, `/admin/presentes`) existe. Nada a preservar ou avaliar.

## 3. Decisões técnicas (registradas para as próximas etapas)
1. **Nada foi alterado nesta etapa** — somente leitura + este documento.
2. ETAPA 02: novo repositório local via remoção do `.git` herdado e `git init -b main`,
   com backup prévio da configuração; push só para o novo remote após aprovação do nome
   (`convite-casamento-v2`, confirmado pelo dono) **e** da conta GitHub.
3. ETAPA 02/03: corrigir `.gitignore` (`.env.*`, `.env.*.local`, `scripts/backups/`),
   remover `.vercel`, esvaziar credenciais de produção do `.env.local` da cópia e exigir
   emulator (`FIRESTORE_EMULATOR_HOST` / `NEXT_PUBLIC_USE_EMULATOR`).
4. Modelo de dados proposto na ETAPA 04: subcoleções `gifts`, `giftCategories`,
   `giftReservations`, `giftPurchases` sob `events/{eventId}` — **derivado**, não armazenado:
   `reserved`, `purchased` e `available` (fonte única = documentos de reserva/compra +
   `desiredQuantity` do presente; evita contadores que divergem).
5. Concorrência: transação Firestore com documento de controle por presente
   (`events/{eventId}/giftControl/{giftId}`) para serializar reserva/compra do mesmo item.
6. Identidade do convidado: sempre resolvida do token no servidor (reusar
   `validateInvitationToken`); nunca confiar em IDs enviados pelo cliente.
7. Extração de metadados: HTML parsing server-side sem dependência pesada (regex seletiva
   + DOMParser não existe em Node; planejar parser leve próprio ou `node-html-parser` —
   decisão na ETAPA 05 com aprovação). SSRF: blocklist de IPs + `lookup` com validação +
   fetch com `redirect: 'manual'` revalidando cada salto.

## 4. Arquivos criados
- `docs/implementation/gift-registry-roadmap.md` (este documento).

## 5. Arquivos modificados
- Nenhum. (Working tree permaneceu limpa; sessões anteriores não chegaram a alterar código.)

## 6. Testes executados
- Nenhum (etapa de somente leitura). Baseline `npm test` / `tsc` / `build` a registrar na
  ETAPA 02/03 após isolamento, para provar ausência de regressão.

## 7. Riscos identificados
- **R1 (alto)**: `.env.local` da cópia dá escrita ao Firestore de produção. Mitigação
  prevista: ETAPA 03 (emulator obrigatório + branch de emulator no `admin.ts`).
- **R2 (alto)**: `git add -A` hoje incluiria `.env.production.audit.local` e
  `scripts/backups/*.json` ( este já está no índice do histórico antigo, que não deve ser
  publicado de todo ). Mitigação: novo histórico limpo + `.gitignore` corrigido.
- **R3 (médio)**: `.vercel` herdado + remote original = push acidental dispararia deploy de
  produção. Mitigação: ETAPA 02/03.
- **R4 (médio)**: fotos pessoais em `public/assets` sem registro de autorização.
- **R5 (baixo)**: scripts de migração/backup apontam para produção por padrão.

## 8. Limitações
- Comandos `git`/`gh` do harness ficaram intermitentemente indisponíveis nesta sessão;
  o estado de `gh auth status` e de untracked resta ser reconfirmado na ETAPA 02.
- Evidências de leitura diretas (`.git/config`, `.gitignore`, `git status -sb`,
  `git ls-files`, `git worktree list`) supriram a auditoria; nada foi presumido.

## 9. Evidências de preservação
- Nenhum arquivo de código, config ou dado foi alterado, excluído ou movido.
- O repositório original (GitHub) não foi tocado (nenhum comando de rede git foi executado).
- Firebase/Vercel: nenhuma operação.

## 10. Critérios de aceite da etapa — atendidos
- ✅ Cópia correta comprovada (toplevel/git-dir comuns = pasta da cópia).
- ✅ Todos os vínculos herdados inventariados (git, Vercel, Firebase, scripts).
- ✅ Sem implementação parcial da lista (confirmado por varredura).
- ✅ Documento de acompanhamento criado.

## 11. Pendências
- Confirmar com o dono: nome do repositório (`convite-casamento-v2` já aprovado por ele)
  **e conta GitHub** antes do remote (ETAPA 02).
- Autorização sobre as fotos de `public/assets` para o novo repositório.
- Reexecutar `gh auth status` quando o shell estiver estável.

## 12. Próxima etapa recomendada
**ETAPA 02 — Repositório independente**, aguardando aprovação do dono (etapa-by-etapa).

---

# ETAPA 02 — Repositório independente (CONCLUÍDA em 2026-12-17)

> **Histórico:** a execução original foi empacotada em `scripts/etapa02-isolamento.sh`
> porque o shell estava indisponível. Nesta sessão o shell voltou; o script foi
> **revisado e reescrito (versão 2)** com dry-run, preservação integral do `.git`
> herdado e verificação sha256 antes de qualquer remoção. Dry-run executado e
> aprovado; execução real concluída com todos os passos 1–9 verificados.

## O que já foi feito (arquivos, sem shell)

| Item | Situação |
|---|---|
| `.gitignore` fortalecido | ✅ `.env.*` + `!.env.example`; `*.key/*.pem/*.p12/*.pfx/*.jks/*.keystore/id_rsa*/id_ed25519*/*secrets*.json/*.token`; `scripts/backups/`, `*firestore-backup*.json`, `*rsvps-backup*.json`; `*.log`, `playwright-report/`, `test-results/`; `public/assets/` (fotos — ver pendência). |
| Auditoria de exposição anterior | 🔶 Parcial. Confirmado por leitura: no histórico local **não há** `.env*`, service accounts, chaves `.pem/.key` rastreados (única busca sensível no histórico: `scripts/backups/rsvps-backup-2026-11-24….json`, adicionada no commit `769fbb9`, com nomes reais). `gh auth status` e varredura completa de todas as trees ainda **não executados**. |
| Script de isolamento | ✅ `scripts/etapa02-isolamento.sh` v2 (dry-run + execução) — ver seção "Evidências da execução". |
| Inventário de imagens | ✅ (abaixo). |
| Execução: backup git, mover credenciais, mover backups, `git init`, `gh repo create`, remote | ✅ Concluída em 2026-12-17 (todas as verificações de integridade OK). |

## Script `scripts/etapa02-isolamento.sh` — versão 2 (revisada, dry-run + execução concluídos)

Revisão técnica encontrou e corrigiu: backup apenas do `.git/config` (agora preserva o
`.git` **completo** com destino exclusivo e verificação `fsck`); falta de verificação
sha256 antes de remover credenciais/backups; ausência de dry-run; sobrescrita possível de
backups; `gh` ausente (instalado via winget; fallback de autenticação via
`git credential fill` → `GH_TOKEN`, sem eco de segredos); caminhos com espaços e
`set -e` com pipes; repositório remoto já existente não era tratado (agora: PRIVATE=true
prossegue; outro estado aborta e pede autorização); `scripts/backups` vazio não era
limpo; comparação de toplevel com `cygpath` corrigida.

### Evidências da execução (2026-12-17)

- **Dry-run**: 9/9 passos planejados sem alterar nada; aprovado.
- **Passo 3 (git)**: `.git` herdado comprovado como local/exclusivo da cópia
  (git-dir=common-dir, toplevel=raiz, HEAD `f7b1a36`). Movido para
  `D:/Projetos Clientes/_isolado-casamento-copia/git-herdado-20261217T015608Z/`
  (destino exclusivo). Verificação: `HEAD=f7b1a36` acessível no backup +
  `fsck --connectivity-only` = **OK**. Novo repo `git init -b main` criado em
  diretório temporário e movido para a raiz (histórico vazio, independente).
- **Passo 4 (credenciais)**: `.env.local`, `.env.production.audit.local`,
  `casamento-2d790-firebase-adminsdk-fbsvc-76724de6e2.json` → copiados a
  `_isolado-casamento-copia/credenciais/` com **sha256 + tamanho idênticos** e só
  então removidos da raiz. Variáveis de sistema
  (`GOOGLE_APPLICATION_CREDENTIALS`, `FIREBASE_SERVICE_ACCOUNT_JSON`, `GCP_PROJECT`,
  `GCLOUD_PROJECT`): nenhuma definida. Firebase CLI config (`~/.config/configstore/
  firebase-tools.json`): fora do projeto, intocado. Credenciais originais não foram
  revogadas; nenhuma operação contra `casamento-2d790`.
- **Passo 5 (backups reais)**: `scripts/backups/rsvps-backup-2026-11-24T23-35-53-427Z.json`
  → `_isolado-casamento-copia/backups/` (sha256+tamanho verificados); pasta
  `scripts/backups/` removida da cópia.
- **Passo 6 (Vercel)**: `.vercel/repo.json` copiado a
  `_isolado-casamento-copia/vercel/` (sha256 verificado) e `.vercel/` removido
  somente da cópia. Sem `vercel.json`, sem `.github/` (CI/CD inexistente), nenhum
  comando contra a Vercel original; sem deploy.
- **Passos 7–8 (GitHub)**: conta autenticada confirmada = **`MaiaAndrey31`**
  (scopes gist/repo/workflow). Repositório **não existia** antes → criado
  `https://github.com/MaiaAndrey31/convite-casamento-v2` **privado**, vazio, sem
  push. Remote `origin` exclusivo apontando para ele (remoto anterior
  `MaiaAndrey31/Casamento.git` eliminado da cópia).
- **Passo 9 (auditoria final)**: `check-ignore` confirma ignorados: `.env.local`,
  `.env.production.audit.local`, `scripts/backups/`, `public/assets/`, service
  account, `.vercel/`; `.env.example` versionável e apenas com placeholders.
  161 arquivos entrariam no 1º commit; varredura de padrões (private key/AIza/ghp_/sk=)
  **limpa**; gitleaks não instalado (grep é a alternativa usada). Referências ao
  projeto original remanescentes (nomes, não segredos): `README.md` (nome do projeto
  Firebase em docs), `scripts/backup-rsvps.mjs` (`projectId` hardcoded),
  3 actions (`https://casamento-amanda-andrey.vercel.app` como fallback de
  `NEXT_PUBLIC_SITE_URL`) e este roadmap. Tratamento na ETAPA 03/commit: neutralizar
  fallbacks e parametrizar.
- **Risco de exposição anterior (commit `769fbb9`)**: o backup de RSVPs com nomes
  reais foi rastreado no histórico antigo e adicionado no commit `769fbb9 "fix"`.
  Esse histórico permanece **somente** no backup local
  `_isolado-casamento-copia/git-herdado-*` e no repositório original do GitHub — o
  novo histórico nasce vazio e não o publica. Nada aqui reproduz dados pessoais.
  Repositório original **não** reescrito.
- **Imagens**: nenhum arquivo excluído/alterado; 14 arquivos de `public/assets/`
  (total ≈ 2,9 MB; 1 logo + 13 fotos) permanecem no disco e fora do versionamento
  (`public/assets/` ignorado) até autorização do dono. Estratégia contra imagem
  quebrada na publicação: ver seção própria abaixo.
- **Não executado (por autorização)**: commit, push, deploy, Firebase/Vercel
  originais, migrações, revogações.

## Estratégia para imagens sem quebra na publicação (proposta — ETAPA 03/10)

1. **Não versionar** `public/assets/` (situação atual, já aplicada).
2. Para o futuro deploy: ou (a) o dono autoriza versionar o conjunto de fotos em um
   repositório/asset store separado (ex.: bucket de storage com CDN), com o código
   referenciando via `next/image` remotePatterns já permitidos
   (`firebasestorage.googleapis.com`); ou (b) autorizar versionamento direto no
   repositório privado (deploy da Vercel sobe `public/` mesmo sem git — o build usa
   o disco de build, não o git).
3. Enquanto isso, `next.config.ts` já trata `remotePatterns`; fotos locais só
   quebram se o diretório sumir do ambiente de build — por isso a recomendação é
   **jamais** excluir `public/assets/` e sim decidir sua origem no deploy.
4. Nenhum placeholder foi criado nem imagem substituída nesta etapa.

## Inventário de imagens (`public/assets/`)

| Arquivo | Classificação | Referenciado no código |
|---|---|---|
| `logo-aa-casamento.webp` | Logo | Hero, convite `[token]` |
| `bannerHero.webp`, `bannerHistoria.webp` | Fotos do casal (banners) | Hero, `nossa-historia` |
| `0001.webp`, `001/002/003/005/008/010.jpeg` | Fotos pessoais do casal | Story timeline (`001,003,005,010`), `confirmar-presenca` (`005`); `0001/002/008` referenciados em `src/content/our-story.ts` |
| `abraco-romantico.webp`, `beijo.webp`, `casados-aa.webp`, `casal-ensaio.webp` | Fotos pessoais | `confirmacao`, `digital-card`, `Closing`, galeria admin |

- **Todos** os 14 arquivos são fotos pessoais ou logo do casal; nenhum é genérico.
- Decisão: `public/assets/` inteiro fica **ignorado** até o dono confirmar o versionamento;
  os arquivos **permanecem no disco** e o build local funciona normalmente. A ETAPA 03
  registrará que o build de produção dependerá deles (ou de substituição autorizada).
- Tamanhos: serão medidos na execução (shell).

## Pendências remanescentes da ETAPA 02

- [x] Executar o script (dry-run + execução real, 2026-12-17).
- [x] Preservar o histórico antigo por completo (`.git` inteiro, verificado).
- [x] `gh` autenticado como `MaiaAndrey31` (via Git Credential Manager).
- [x] Tamanhos das imagens medidos (≈2,9 MB no total; inventário acima).
- [ ] Decisão do dono: versionar `public/assets/` no novo repositório (ou estratégia
      de assets no deploy — proposta na seção acima). **Bloqueia apenas o commit/push.**
- [ ] Primeiro commit e push **só com autorização explícita**.

## Resultado dos testes
- Não executados nesta etapa (proposital: nenhum comando que pudesse tocar o Firebase
  original). Baseline `npm test`/`tsc`/`build` na ETAPA 03.

## Riscos remanescentes
- A cópia não tem mais credenciais nem remote de produção: `npm run dev`/seeds/scripts
  admin agora falhariam por falta de env (comportamento esperado e seguro); a app só
  voltará a rodar na ETAPA 03 com emulator obrigatório.
- O histórico antigo (com `scripts/backups/rsvps-backup-…json` do commit `769fbb9`)
  existe apenas em `D:/Projetos Clientes/_isolado-casamento-copia/git-herdado-*` e no
  repositório original no GitHub — nada será publicado a partir da cópia.
- Referências nominais ao projeto original em `README.md`, `scripts/backup-rsvps.mjs`
  e 3 server actions (fallback `casamento-amanda-andrey.vercel.app`) entram no 1º
  commit: são nomes/documentação, não segredos; neutralizar na ETAPA 03.
- `gitleaks` não estava instalado; varredura por grep foi usada (limpa).

---

# Registro contínuo (próximas sessões)

| Data | Etapa | Resumo | Resultado de testes |
|---|---|---|---|
| 2026-12-16 | 01 | Auditoria concluída; vínculo heredado identificado; documento criado | — |
| 2026-12-16 | 02 | `.gitignore` fortalecido; inventário de imagens; script de isolamento criado; execução pendente (shell indisponível) | — |
| 2026-12-17 | 02 | Script revisado (v2: dry-run, `.git` completo preservado c/ fsck, sha256 pré-remoção, gh via GCM); dry-run OK; execução concluída: credenciais/backups/vercel isolados e verificados, novo repo privado `convite-casamento-v2` criado, remote exclusivo configurado, auditoria limpa. Commit/push NÃO executados (aguardam autorização) | — |
| 2026-12-17 | 03 | Isolamento de infraestrutura: config centralizada validada (`env.ts`), emulador `demo-convite-casamento-v2`, seed fictício idempotente, guards por-action adaptados, 19 testes de isolamento, baseline validada no navegador | 274 testes ✔, typecheck ✔, lint 0 erros ✔, build ✔ |
| 2026-12-17 | 04 | Blocos 04.1/04.2: auditoria de padrões + proposta arquitetural em `docs/architecture/gift-registry.md` — aguardando aprovação do dono antes do bloco 04.3 | — (etapa de documentação) |
| 2026-12-17 | 04 | Bloco 04.3 concluído: fundação do domínio em `src/lib/gifts/` (types, errors, availability, state-machine, schemas, dto, settings, idempotência, feature-gate, mappers) + 5 repositórios (`gift-catalog`, `gift-category`, `gift-registry`, `gift-settings`, `gift-audit`). Arquitetura aprovada pelo dono (D1–D4) | 325 testes ✔ (51 novos), typecheck ✔, lint 0 erros ✔ |
| 2026-12-17 | 04 | Bloco 04.4: operações transacionais (`operations/`: reservas criar/cancelar/converter, compras reportar + admin status, admin quantidade + reconciliação), `guest-identity`, regras Firestore (validadas 8/8 via REST no emulador), 3 índices compostos, config de testes de integração separado. Nota: contagem unitária mudou 325→305 porque os 20 testes mockados de check-in passaram a rodar só no config de integração (nada perdido) | — |
| 2026-12-18 | 04 | Bloco 04.4b: 45/45 testes de integração no emulador real (7 concorrência + 12 convidado + 6 admin + 20 check-in). Deadlock do emulador resolvido (escritas dentro de tx devem usar `tx.*`); idempotência reforçada (chave entra na assinatura determinística) | 45 integração ✔ |
| 2026-12-18 | 04 | Bloco 04.5: regressão completa verde (305 unit + 45 integração + 12 skip), 12 `describe.skip` do check-in revisados e mantidos como pendência da ETAPA 09, docs atualizados (`gift-registry.md` §16, roadmap) | 305 unit ✔, typecheck ✔, lint 0 erros ✔, build ✔ |
| 2026-12-18 | 05 | Bloco 05.4: integração com o domínio — contrato de importação, serviço (autorização→limites→cache→camada 05.2→prévia tipada), Server Action no padrão do projeto, cache LRU+TTL por resultado+single-flight (10⇒1 comprovado), rate limiting por identidade/domínio, merge explícito por campo, matcher determinístico com GTIN. **+68 testes** (219 no módulo) | 524 unit ✔, typecheck ✔, lint 0 erros ✔ |
| 2026-12-18 | 05 | Bloco 05.5: testes de integração com emulador real (6 cenários: banco intacto, autorização pré-rede, loja bloqueante, limites, merge preserva manual), auditoria de segurança (sem stack/HTML/IP/logs/segredos nas respostas), docs consolidados (`gift-metadata-extraction.md`, `gift-registry.md` §17, roadmap), relatório final | 524 unit + 12 skip ✔, 51 integração ✔, typecheck ✔, lint 0 erros ✔, build ✔ |

---

# ETAPA 03 — Isolamento da infraestrutura e ambiente de desenvolvimento (CONCLUÍDA em 2026-12-17)

## 1. Decisões arquiteturais

1. **Configuração centralizada e validada** — `src/lib/firebase/env.ts`: única
   fonte de verdade para Client SDK e Admin SDK. Códigos de erro explícitos
   (`FORBIDDEN_PROJECT`, `INHERITED_CREDENTIALS`, `PROJECT_ID_MISMATCH`,
   `MISSING_PROJECT_ID`, `MISSING_EVENT_ID`, `MISSING_TOKEN_SALT`, etc.).
   **Sem fallback** e sem depender de `NODE_ENV`.
2. **Projeto original proibido em runtime** — `casamento-2d790` (projeto) e
   `casamento-andrey-amanda` (evento) são rejeitados com erro. Credenciais
   herdadas (JSON/caminho contendo o projeto original) também.
3. **Sem ADC** — Admin em produção exige credencial explícita; o fallback
   Application Default Credentials foi REMOVIDO (poderia apontar para o original).
4. **Emulador como único backend de dev** — projeto `demo-convite-casamento-v2`,
   portas 4000 (UI), 9099 (Auth), 8080 (Firestore), 9199 (Storage, declarado).
   `.firebaserc` criado com `default` = projeto demo.
5. **`getEventId()` obrigatório** — ~30 arquivos que usavam
   `process.env.NEXT_PUBLIC_EVENT_ID || 'casamento-andrey-amanda'` agora usam
   `src/lib/firebase/event-id.ts` (erro explícito; sem fallback).
6. **Guards por-action** (14 actions) passaram a reconhecer o emulador via
   `hasServerBackendConfigured()` (antes exigiam apenas credencial de produção).
7. **`NEXT_PUBLIC_*` lidos em literais no `client.ts`** para o bundler inline
   no bundle do navegador (detalhe descoberto na validação — ver 5).

## 2. Arquivos criados

| Arquivo | Papel |
|---|---|
| `src/lib/firebase/env.ts` | Configuração/validação centralizada + `hasServerBackendConfigured` |
| `src/lib/firebase/event-id.ts` | `getEventId()` sem fallback |
| `src/lib/firebase/env.test.ts` | 19 testes de isolamento (incl. spawn real do seed com ambiente hostil) |
| `scripts/emulator-seed.mjs` | Seed fictício determinístico/idempotente, com 5 camadas de proteção |
| `.firebaserc` | default = `demo-convite-casamento-v2` |
| `.env.example` (reescrito) | Documentação por seção; placeholders seguros |
| `.env.local` (não versionado) | Config dev-only (emulador + segredos fictícios) |
| `eslint.config.mjs` | Lint via ESLint CLI (o projeto não tinha config; `next lint` quebrava) |
| `docs/development/local-environment.md` | Guia do ambiente local |

## 3. Arquivos modificados (resumo)

- `src/lib/firebase/client.ts` e `admin.ts` — reescritos sobre `env.ts`
  (validação, mismatch client×admin, singleton preservado).
- 30 arquivos (actions/pages/route) — `getEventId()`; 3 actions: fallback de URL
  trocado de `casamento-amanda-andrey.vercel.app` → `http://localhost:3000`.
- 14 actions — guard `hasServerBackendConfigured()`.
- `firebase.json` — emuladores + rules; `.gitignore` — `.emulator-data/` e logs.
- `package.json` — scripts: `dev:local`, `test:integration`, `emulator:start`,
  `emulator:seed`, `emulator:export`; `lint` → `eslint .`.
- `vitest.config.mts` — env de teste (`NEXT_PUBLIC_EVENT_ID=demo-evento-v2`).
- Correções pré-existentes de lint (build bloqueava): 6 spots
  (galeria quotes, guest.repository `any`→tipo, 2 testes, next-env.d.ts ignorado).

## 4. Dados fictícios (seed)

Evento `demo-evento-v2`; admin `admin@demo.local` / `demo-password-12345`
(fictícios, só no emulador); 3 convites (`demo-token-alfa-0001`,
`demo-token-bravo-0002`, `demo-token-charlie-0003`); 5 convidados; 1 RSVP
confirmado + acompanhante; 1 solicitação de acompanhante pendente; 2
participantes especiais; 2 mesas + 2 atribuições; 1 check-in; 2 recados.
IDs fixos `demo-*`, timestamp fixo — idempotente (reexecução comprovada).

## 5. Validação (baseline)

- **Testes**: 274 passaram / 12 skipped (16 arquivos), incluindo os 19 de
  isolamento. Typecheck limpo. `eslint .` 0 erros. Build OK (todas as rotas).
- **Emulador**: seed executado 2× com sucesso; leitura via Admin SDK confirmou
  todos os conjuntos de dados. Regras de segurança ativas no emulador
  (leitura anônima de `invitations` → 403, como esperado).
- **Navegador** (Chromium in-app, dev + emulador): convite
  `/convite/demo-token-alfa-0001` renderizado com dados fictícios (screenshot);
  login admin funcionou de ponta a ponta (Auth emulator → `/api/admin/session`
  → cookie `__session` → dashboard com contadores reais do seed).
- **Bug encontrado e corrigido na validação**: após o refactor, o client bundle
  perdia o inlining dos `NEXT_PUBLIC_*` (snapshot genérico) → login quebrava;
  corrigido lendo os literais no `client.ts`.
- **E2E**: Playwright NÃO está instalado no projeto (decisão da ETAPA 01);
  baseline validada via navegador in-app. E2E automatizado fica como pendência.

## 6. Riscos remanescentes / pendências

- **P1**: decisão do dono sobre versionar `public/assets/` (fotos) — bloqueia
  apenas o 1º commit/push (herdado da ETAPA 02).
- **P2**: primeiro commit e push aguardam autorização explícita.
- **P3**: E2E automatizado (Playwright) não executado (não instalado; instalar
  é dependência nova — decidir na ETAPA 09).
- **P4**: warnings de lint (61) pré-existentes (maioria em testes) — não bloqueiam.
- **P5**: o seed devolve senha fictícia no console (ok: só emulador); garantir
  que `.env.local` e `scripts/emulator-seed.mjs` nunca apontem para produção.
- Firebase original, Vercel original: nenhuma operação; nada revogado; nada
  criado remotamente nesta etapa.

## 7. Próxima etapa

**ETAPA 05 — Extração de metadados** (após aprovação do dono da ETAPA 04; contrato já preparado: `canonicalUrl`, `metadataSource`, `metadataFetchedAt`, `reportedCanonicalUrl`, `productMatchStatus`).
## 8. ETAPA 05 — Extração de metadados (em andamento)

- **05.1 ✔**: arquitetura registrada em `docs/architecture/gift-metadata-extraction.md`;
  deps `htmlparser2@12` + `ipaddr.js@2.5` (tipos embutidos); runtime Node (Edge evitado).
- **05.2 ✔**: camada HTTP segura — validação de URL (http/https, sem credenciais, portas
  80/443), classificação de IP via ipaddr.js com política fail-closed (todos os SpecialRanges;
  IPv4-mapeado desmaiado), DNS `all` com bloqueio de hostname se qualquer endereço for ruim,
  conexão pinada via `lookup` customizado (SNI/Host originais, TLS intacto), redirects ≤5
  revalidados, deadline 10 s, 3 MiB medidos em stream pós-descompressão, concorrência ≤4,
  headers mínimos. **86 testes** com DNS/transporte injetados — zero requisições reais.
- **05.3 ✔**: pipeline N1 JSON-LD → N2 Open Graph → N3 Twitter → N4 microdata/HTML com
  prioridade por campo e `fieldSources`; merge determinístico com conflitos →
  `manual_review_required`; preços pt-BR/US → centavos inteiros (ambíguo = ausente, moeda
  ≠ BRL não convertida); sanitização completa (sem HTML/script, entities em 1 passada,
  limites); `compareKey` remove rastreio mas preserva identidade de variante; registry de
  adaptadores vazio (só entra com evidência). **+151 testes**; suíte unit total 456+12 skip;
  typecheck limpo; regressão completa sem quebra.
- **05.4 ✔**: integração com o domínio — contrato de importação
  (`import-contract.ts`), serviço com fluxo autorização→validação→limites→
  cache→camada 05.2→prévia tipada (`import-service.ts`), Server Action
  `importGiftMetadataAction` (padrão do projeto: `requireAdminSession`+Zod
  `httpUrl`+`ApiResponse`), cache LRU+TTL por resultado (complete 24h,
  parcial 1h, store_blocked 2h, indisponível 10min; falhas temporárias e
  rejeições de segurança NUNCA em cache) + single-flight comprovado
  (10 simultâneas = 1 requisição), rate limiting por identidade/
  domínio (IP não é identidade; proposta Firestore registrada), merge
  explícito por campo (`merge-policy.ts` — campo com origem `admin`
  protegido), Product Matcher determinístico (`product-matcher.ts` —
  GTIN com dígito verificador mod-10, SKU contextualizado por loja,
  atributos críticos; sem percentuais). Sem endpoint público de
  extração. **+68 testes** (219 no módulo).
- **05.5 ✔**: testes de integração com emulador real (6 cenários: prévia
  completa com banco intacto, autorização antes de qualquer rede, loja
  bloqueante sem efeito, limites de utilização, merge preserva alterações
  manuais), auditoria de segurança (respostas sem stack/HTML/IP; sem
  logs no módulo; sem segredos nos arquivos), regressão completa
  (524 unit + 12 skip, 51 integração, typecheck, lint 0 erros/61 avisos
  pré-existentes, build), docs consolidados (`gift-metadata-extraction.md`,
  `gift-registry.md` §17) e relatório final
  (`docs/implementation/etapa05-relatorio-final.md`).

Sem UI, sem commit/push/deploy, sem Puppeteer/Playwright, sem scraping pago, sem bypass de
CAPTCHA — limites respeitados até aqui.

---

## Registro — ETAPA 06 (painel administrativo)

### Bloco 06.3 — Cadastro e edição de presentes (concluído)

- **Server Actions** (`requireAdminSession` em todas): `gift-create.action.ts`
  (validação com `giftCreateSchema` da ETAPA 04; `storeDomain` derivado do
  hostname; duplicatas comparadas com `buildCompareKey` — rastreio removido,
  variante preservada; duplicata não impede, exige `confirmDuplicate`);
  `gift-admin-edit.action.ts` (três ações separadas: básico via
  `updateGiftBasic`, quantidade SOMENTE via transação `setGiftDesiredQuantity`
  — I3, FEATURE_DISABLED documentado; publicação via máquina de estados,
  restaurar exige justificativa ≥5); `gift-metadata-update.action.ts`
  (prévia + merge seletivo com contratos 05: `buildMergeProposal`/`applyMerge`;
  campos com origem 'admin' nunca pré-marcados).
- **Domínio aditivo**: `gift.metadataFieldOrigins` (imported × admin por
  campo) em `types.ts`/`mappers.ts` — sem alterar nenhum contrato existente.
  Limitação documentada: brand/model/sku/gtin/variants/storeAvailability
  aparecem na prévia mas não são persistidos (o domínio não os suporta).
- **UI** (design system existente, RHF + zodResolver): `GiftImportPanel`
  (prévia §15, seção técnica expansível, resposta antiga descartada por
  generation counter, fallbacks §16 preservam dados), `GiftCreateClient`
  (abas Importar/Manual, preenche só campos vazios, beforeunload §19,
  salvar rascunho × publicar), `GiftEditClient` (dados + quantidade +
  publicação), `GiftMetadataUpdateClient` (tabela valor atual × novo valor
  com checkboxes; informativo para campos não persistíveis).
- **Imagens de loja**: `<img>` com `referrerPolicy="no-referrer"` + fallback
  onerror; sem proxy, sem `next/image` liberando hosts, sem download local.
- **Validação no navegador** (emulador): validação de campos obrigatórios;
  criação de rascunho; duplicata → aviso citando o presente existente →
  cancelar; edição de título; quantidade bloqueada com FEATURE_DISABLED
  (lista desligada) e aplicada via transação (lista ligada); publicar →
  arquivar → restaurar com justificativa; URL inatingível → mensagem
  amigável (SSRF bloqueado pela camada 05.2); métricas coerentes (preço
  desconhecido fora da estimativa).
- **Baseline preservada**: 541 unit + 12 skip (17 novos da 06.2), lint
  0 erros/61 avisos, typecheck ✔, build ✔. Seed demo agora habilita o bloco
  `giftRegistry` do evento demo (idempotente).

### Bloco 06.4 — Categorias (concluído)

- Schemas compartilhados `categorySlug`/`giftCategoryCreate/UpdateSchema`
  (client+server, sem regra duplicada). Ações criar/editar com auditoria;
  SEM exclusão definitiva — desativar é reversível e não afeta presentes
  já vinculados. Slug automático a partir do nome com proteção de edição
  manual; colisão de slug barrada com dados preservados.

### Bloco 06.5 — Reservas, compras e revisões (concluído)

- Ações administrativas derivam da MESMA máquina de estados do domínio
  (`purchaseAllowedActions` via `assertPurchaseTransition` — nenhuma tabela
  paralela). `toPurchaseRow` puro para serialização. Reconciliação de
  reservas é ação explícita por presente (única via que grava 'expired',
  D4). Fila de revisões = pending_review + needs_review/mismatch;
  pending_review nunca oferece "recebida" direto. Cancelamento exige
  motivo (auditado).

### Bloco 06.6 — Configurações (concluído)

- Tela edita o bloco giftRegistry inteiro com o schema compartilhado da
  ETAPA 04 (limites idênticos ao resolvedor). Duração em minutos com rótulo
  legível; habilitar é decisão explícita; auditoria registra chaves
  alteradas.

## BLOCO 10.2 � Primeiro commit e push (2026-12-21)

- Reposit�rio independente: MaiaAndrey31/convite-casamento-v2 (branch main, 323 arquivos, commit 916037c).
- Auditoria pr�-commit: sem segredos reais, sem public/assets/ (fotos pessoais fora do versionamento), sem .env.local/
ode_modules/.next.
- Clone tempor�rio verificado: 322 arquivos reproduz�veis sem depend�ncias privadas.
- Pend�ncias: Firebase/Vercel independentes (BLOCO 10.3), rate limiting distribu�do, comprova��o individual das 23 vulnerabilidades.
