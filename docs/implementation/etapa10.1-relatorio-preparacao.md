# ETAPA 10.1 — Conferência Final e Preparação (BLOCO 10.1)

Data: 2026-12-21 · Status: **concluída — aguardando autorização para o BLOCO 10.2**
Nenhum commit, push, deploy, criação de infraestrutura ou acesso a dados reais executado.

## 1. Escopo e baseline

- Diretório: `D:/Projetos Clientes/Casamento - Copia`
- Repositório: `MaiaAndrey31/convite-casamento-v2` (remote `origin` exclusivo, sem commits ainda — `git log` confirma branch `main` vazia)
- Firebase: emulador `demo-convite-casamento-v2` (`.firebaserc` → `demo-convite-casamento-v2`)
- Baseline revalidada nesta etapa: **591 unitários passed / 12 skipped** (45 arquivos), **51 integração passed** (5 arquivos), TypeScript limpo, lint 0 erros / 61 warnings pré-existentes, build OK.

## 2. Evidências dos fluxos críticos

| # | Fluxo | Evidência | Status |
|---|---|---|---|
| 1 | Convite → catálogo → detalhe → reserva | E2E `tests/e2e/gifts/gifts.spec.ts` (catálogo, busca, login admin, criação manual); `gift-guest.action.ts` resolve identidade via token, nunca confia em `eventId`/`invitationId` do cliente | ✅ |
| 2 | Reserva → refresh → recuperação | `guest-lifecycle.integration.test.ts`: replay com mesma chave devolve a mesma reserva; `expiresAt` calculado no servidor; disponibilidade recalculada por `computeAvailability` | ✅ |
| 3 | Reserva → compra externa → declaração | `concurrency.integration.test.ts` cenário 4 (reserva × compra direta na última unidade); `guest-lifecycle` compra pós-expiração com vínculo histórico | ✅ |
| 4 | Declaração → disponibilidade → painel admin | `admin-lifecycle.integration.test.ts`: `reported → acknowledged → received`, `pending_review` preserva histórico; `admin-ops-utils`/`gift-admin-ops.action.ts` | ✅ |
| 5 | Cancelamento → restauração | `guest-lifecycle`: cancelar libera unidade para outro convidado; re-execução é no-op idempotente | ✅ |
| 6 | Compra sem reserva | `reportPurchase` com `allowPurchaseWithoutReservation`; teste de compra direta na última unidade | ✅ |
| 7 | Compra após expiração | `guest-lifecycle`: reserva expirada + disponibilidade livre → compra vinculada; sem disponibilidade → `pending_review` | ✅ |
| 8 | Produto incompatível → revisão admin | `admin-ops-utils`: `pending_review`/`needs_review`/`mismatch` entram na fila de revisões; `pending_review` nunca vai direto a `received` | ✅ |
| 9 | Falha de extração → declaração preservada | `metadata-extraction.integration.test.ts`: importação não cria/alterar presentes, reservas ou compras; autorização antes de qualquer rede; `store_blocked`/`usage_limited` controlados | ✅ |
| 10 | Consulta dos próprios compromissos | `getMyGiftState` (Server Action) — retorna apenas o estado do convidado autenticado pelo token | ✅ |
| 11 | Dois convidados, última unidade | `concurrency.integration.test.ts`: 2 e 10 convidados disputando 1 unidade — exatamente 1 reserva ativa; `version` do gift incrementa | ✅ |
| 12 | Retry sem duplicação | `guest-lifecycle`: mesma chave + mesmos parâmetros → replay do mesmo documento; mesma chave + parâmetros diferentes → `IDEMPOTENCY_CONFLICT` | ✅ |

**Lacunas reais (não bloqueantes):** E2E cobre apenas catálogo/admin/convite básico (6 testes desktop + 6 mobile); os fluxos 2–12 são provados por integração transacional no emulador, não por navegador. Sem refatoração adicional nesta etapa.

## 3. Segurança do ambiente

- ✅ Projeto Firebase efetivamente usado: `demo-convite-casamento-v2` (`.firebaserc`, `.env.local`).
- ✅ Sem credenciais originais: `.env.local` contém apenas placeholders demo (`demo-api-key-nao-real`, `demo-evento-v2`, `demo-password-12345` fictício); `scripts/emulator-seed.mjs` rejeita `casamento-2d790`, exige `demo-` e falha se houver credencial real.
- ✅ Sem acesso ao Firebase original: nenhum script de produção executado; `firebase.json` aponta só para emuladores locais (4000/9099/8080/9199).
- ✅ Sem Vercel herdada: `.vercel/` ignorada no `.gitignore`; nenhum `vercel.json`; nenhum comando remoto executado.
- ✅ Sem dados reais no emulador: seed 100% fictício (`demo-*`, nomes "Exemplo", timestamp fixo `2026-01-01`).
- ✅ Proteções contra configuração incorreta: `src/lib/firebase/env.ts` (códigos `FORBIDDEN_PROJECT`, `INHERITED_CREDENTIALS`, `PROJECT_ID_MISMATCH`, `MISSING_*`); `emulator-seed.mjs` valida host localhost, `USE_EMULATOR=true`, prefixo `demo-`.
- ✅ Estabilidade: `env.test.ts` 19/19 em 3 execuções consecutivas (ETAPA 09.2); suíte completa reexecutada nesta etapa sem flakiness.

## 4. Auditoria de vulnerabilidades (23)

`npm audit` (2026-12-21): **23 vulnerabilidades — 15 moderate, 6 high, 2 critical**. Nenhuma P0/P1 bloqueante para o BLOCO 10.1; nenhuma correção aplicada com `--force`.

| Dependência | Versão | Severidade | Direta/Transitiva | Produção/Dev | Caminho de exploração | Aplicabilidade real | Correção |
|---|---|---|---|---|---|---|---|
| `zod` | 3.25.76 | high | direta | prod | `GHSA-mrhx-c7xc-m3w5` — exaustão de memória validando coleções grandes | Baixa: inputs validados com limites de tamanho nas Server Actions | `zod@4.6.7` (breaking) — **não aplicar** sem migração |
| `firebase` | 11.10.0 | high | direta | prod | via `@firebase/firestore` → `@grpc/grpc-js` | Baixa: uso apenas client-side, sem `getAuthContext` customizado | `firebase@13.5.1` (major) |
| `@grpc/grpc-js` | 1.9.16 | high | transitiva | prod | `GHSA-...` — certificado não autorizado em certas configs | Baixa: via `firebase-admin`/`@google-cloud/firestore`, sem mTLS customizado | via `firebase-admin@14.7.0` |
| `postcss` | 8.5.33 | high | transitiva | prod | `GHSA-qx2v-qp2m-jg93` — XSS via `</style>` no stringify | Baixa: build-time apenas, CSS gerado pelo próprio Next | via `next@16.5.3` (major) |
| `cross-spawn` | 7.0.6 | critical | transitiva | dev | `GHSA-ghv9-86vm-4v8` — command injection no Windows (batch) | Baixa: devDependency via ESLint/Next CLI; não exposto a input do usuário | `npm audit fix` (sem breaking) |
| `websocket-driver` | 0.7.5 | critical | transitiva | dev | 8 advisories: DoS por headers/frames malformados | Baixa: devDependency (via `firebase-tools`/Playwright) | `npm audit fix` (sem breaking) |
| `next` | 15.5.29 | moderate | direta | prod | via `postcss` | Baixa: build-time | `next@16.5.3` (major) |
| `firebase-admin` | 13.10.0 | moderate | direta | prod | via `@google-cloud/firestore`/`storage` | Baixa: server-side, sem exposição direta | `firebase-admin@14.7.0` (major) |
| `@google-cloud/firestore` | 7.11.6 | moderate | transitiva | prod | via `google-gax` → `uuid` | Baixa: uso interno do Admin SDK | via `firebase-admin@14.7.0` |
| `@google-cloud/storage` | 7.22.0 | moderate | transitiva | prod | via `retry-request`/`teeny-request` | Baixa: uploads admin | via `firebase-admin@14.7.0` |
| `google-gax` | 4.6.1 | moderate | transitiva | prod | via `uuid` | Baixa: interna | via `firebase-admin@14.7.0` |
| `uuid` | 9.0.1 | moderate | transitiva | prod | `GHSA-w5hq-g745-h8pq` — bounds check v3/v5/v6 | Baixa: uso interno, sem `buf` externo | via `firebase-admin@14.7.0` |
| `@typescript-eslint/*` (5 pacotes) | 8.72.2 | moderate | transitiva | dev | via `minimatch` (DoS por globparts) | Baixa: apenas lint | `npm audit fix` (sem breaking) |
| `minimatch` | 3.1.5 | moderate | transitiva | dev | `GHSA-g3hv-75wg-m249` | Baixa: dev | `npm audit fix` |
| `gaxios` | 6.7.1 | moderate | transitiva | prod | via `uuid` | Baixa: interna | `npm audit fix` |
| `retry-request` / `teeny-request` | 7.0.2 / 9.0.0 | moderate | transitiva | prod | via `uuid` | Baixa: interna | via `firebase-admin@14.7.0` |

**Classificação:** bloqueantes (auth/autorização/SSRF/código/dados): **nenhuma** — todas são transitivas de build/dev ou de SDKs internos, sem entrada de usuário não confiável. Não bloqueantes: as 23. `npm audit fix --force` **não executado** (mudaria majors: `next` 16, `firebase` 13, `zod` 4).

## 5. Rate limiting — reavaliação serverless

- **Atual:** `src/lib/gifts/metadata/rate-limit.ts` — contadores em memória por processo (admin 30/h, convidado 10/h, domínio 10/h; janela fixa de 1 h). `import-service.ts` usa os limiters; `gift-guest.action.ts` **não** usa rate limiter próprio (identidade via token + idempotência + transação).
- **Limitações Vercel:** múltiplas instâncias, cold starts e reinicializações zeram contadores; requisições simultâneas podem exceder o limite por instância; reservas excessivas e extração de metadados não são limitadas globalmente.
- **Alternativa recomendada (sem serviço novo):** contador distribuído em Firestore — `events/{eventId}/usageCounters/{key}` com incremento transacional (`FieldValue.increment`) na janela fixa atual. Custo: ~1 leitura + 1 escrita por operação pública; suficiente para o porte do projeto. Redis/Upstash **não** recomendados nesta fase (custo/complexidade sem necessidade comprovada).
- **Decisão:** manter em memória para o BLOCO 10.1 (não bloqueia publicação); implementar contador Firestore antes da ativação definitiva (BLOCO 10.7). Não liberar operações públicas sem essa proteção distribuída.

## 6. Auditoria Git

- **Remote:** `origin` → `https://github.com/MaiaAndrey31/convite-casamento-v2.git` (fetch/push). Único remote.
- **Histórico:** nenhum commit (`main` vazia); sem histórico herdado.
- **`.gitignore`:** cobre `.env*` (exceto `.env.example`), `*firebase-adminsdk*.json`, `*service-account*.json`, `public/assets/`, `scripts/backups/`, `*firestore-backup*.json`, `*rsvps-backup*.json`, `test-results/`, `playwright-report/`, `.vercel/`, `node_modules/`, `.next/`.
- **Verificado:** `git check-ignore` confirma `.env.local`, `public/assets`, `test-results`, `playwright-report`, `.vercel` ignorados.
- **Segredos:** varredura por `casamento-2d790`, `AIza`, `ghp_`, `BEGIN PRIVATE`, `demo-password` — apenas referências a nomes de projeto e valores demo fictícios (`.env.example`, `emulator-seed.mjs`, `tests/e2e/fixtures/demo.ts`). Nenhum `.env` real, service account ou backup real candidato.
- **Dados pessoais:** nenhum nome real de convidado nos arquivos candidatos (apenas "Exemplo"/"demo-*").
- **Fotos:** `public/assets/` (14 arquivos, ~2,9 MB) **fora** do versionamento — aguardam autorização do dono.
- **321 arquivos** candidatos ao primeiro commit (ver §7).

## 7. Arquivos seguros / excluídos

**Seguros para versionamento (321 arquivos):** todo o código em `src/`, `tests/`, `docs/`, `scripts/`, configs (`package.json`, `package-lock.json`, `tsconfig.json`, `next.config.ts`, `firebase.json`, `firestore.rules`, `firestore.indexes.json`, `playwright.config.ts`, `vitest*.config.*`, `eslint.config.mjs`, `postcss.config.mjs`), `.env.example`, `.firebaserc`, `.gitignore`, `PROGRESSO.md`, `README.md`.

**Excluídos (não versionar):** `.env.local`, `public/assets/` (fotos pessoais), `scripts/backups/`, `test-results/`, `playwright-report/`, `.vercel/`, `node_modules/`, `.next/`, `.emulator-data/`, `*.log`, `*.tsbuildinfo`.

## 8. Estratégia de imagens

- `public/assets/` permanece fora do Git (14 fotos pessoais, ~2,9 MB). Build local funciona porque os arquivos existem no disco.
- **Recomendação:** manter `public/assets/` ignorado no primeiro commit; na publicação, decidir entre (a) versionar as fotos no repositório privado (deploy da Vercel sobe `public/`), ou (b) migrar para Firebase Storage com `next/image` `remotePatterns` já configurados (`firebasestorage.googleapis.com`). Não publicar fotos sem autorização explícita.

## 9. Pendências e custos

- **Pendências:** (1) autorização do dono para o primeiro commit/push; (2) decisão sobre `public/assets/`; (3) contador distribuído Firestore (BLOCO 10.7); (4) `npm audit fix` sem `--force` para `cross-spawn`/`websocket-driver`/`minimatch` (dev, não bloqueante); (5) migração de `zod`/`next`/`firebase` para majors (não bloqueante).
- **Custos estimados:** Firebase Spark (grátis) suficiente para o volume atual; Firestore em modo Spark com regras atuais; Vercel Hobby (grátis) para preview; sem Redis/Upstash. Alertas de orçamento a configurar na criação do projeto (BLOCO 10.3).

## 10. Plano do primeiro commit (aguardando autorização)

1. Confirmar remote e branch `main` vazia.
2. `git add` apenas arquivos auditados (sem `git add .` indiscriminado — verificar `git status` antes).
3. Verificar segredos no staged (`git diff --cached` + varredura de padrões).
4. Mensagem sugerida: `feat: initialize independent wedding invitation with gift registry`.
5. Push somente com autorização expressa (incluindo hash/branch/quantidade de arquivos).

**Parecer:** BLOCO 10.1 concluído. Nenhum problema P0/P1 aberto. Aguardando autorização para o BLOCO 10.2.
