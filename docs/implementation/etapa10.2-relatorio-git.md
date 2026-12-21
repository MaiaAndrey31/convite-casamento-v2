# BLOCO 10.2 — Primeiro Commit e Push (repositório independente)

Data: 2026-12-21 · Status: **concluído — aguardando autorização para o BLOCO 10.3**

## 1. Verificação pré-commit

- Diretório de trabalho: `D:/Projetos Clientes/Casamento - Copia` (raiz Git, branch `main`, sem commits).
- Remote: `origin` → `https://github.com/MaiaAndrey31/convite-casamento-v2.git` (único remote).
- `git ls-remote --heads origin` retornou vazio — repositório remoto sem branches (sem histórico herdado).
- `git config user.name/email`: `Andrey Maia <maiaandrey31@outlook.com>`.
- Baseline reutilizada (sem reexecução completa): 591 unitários / 12 skipped, 51 integração, TypeScript limpo, lint 0 erros / 61 warnings, build OK (ETAPA 09 + 10.1).

## 2. Auditoria de arquivos

- **322 arquivos** candidatos (após atualização do README e deste relatório).
- Excluídos por `.gitignore`: `.env.local`, `public/assets/` (14 fotos pessoais, ~2,9 MB), `scripts/backups/`, `test-results/`, `playwright-report/`, `.vercel/`, `node_modules/`, `.next/`, `.emulator-data/`, `*.log`.
- Verificado com `git check-ignore`: `.env.local`, `public/assets`, `test-results`, `playwright-report`, `.vercel`, `node_modules`, `.next` ignorados.
- Segredos: varredura por `casamento-2d790`, `AIza`, `ghp_`, `BEGIN PRIVATE`, `demo-password` — apenas nomes de projeto e valores demo fictícios (`.env.example`, `emulator-seed.mjs`, `tests/e2e/fixtures/demo.ts`). Nenhum `.env` real, service account ou backup real candidato.
- Dados pessoais: nenhum nome real de convidado nos arquivos candidatos (apenas "Exemplo"/`demo-*`).
- Arquivos grandes: nenhum acima de 200 KB exceto `package-lock.json` (336 KB, esperado).

## 3. Assets

- `public/assets/` contém 14 arquivos de imagem (hero, história, galeria, logo) referenciados via `getAssetPath()` em `src/config/wedding.ts` — **runtime apenas**, sem import estático no build.
- Clone sem `public/assets/` compila e sobe; imagens pessoais retornam 404 (fallback visual pendente de decisão de produção — BLOCO 10.4).
- Decisão registrada: manter `public/assets/` fora do primeiro commit; na produção, versionar no repositório privado ou migrar para Firebase Storage (`next/image` `remotePatterns` já configurados).

## 4. Vulnerabilidades (23)

- 15 moderate, 6 high, 2 critical. Nenhuma bloqueante para o primeiro commit.
- `npm audit fix --force` **não executado** (mudaria majors: `next` 16, `firebase` 13, `zod` 4).
- Condição obrigatória anterior ao deploy público: comprovação individual das críticas (`cross-spawn` 7.0.6, `websocket-driver` 0.7.5) — advisory, dependência, versão, caminho, aplicabilidade, condições de exploração, mitigação e justificativa de aceitação do risco. Ver `etapa10.1-relatorio-preparacao.md` §4.

## 5. Rate limiting

- Implementação atual: contadores em memória por processo (admin 30/h, convidado 10/h, domínio 10/h; janela fixa de 1 h) em `src/lib/gifts/metadata/rate-limit.ts`.
- Limitação serverless: múltiplas instâncias, cold starts e reinicializações zeram contadores; sem garantia global.
- Solução distribuída recomendada: contador em Firestore (`events/{id}/usageCounters`) com incremento transacional — sem Redis/Upstash. Avaliar antes da exposição pública (BLOCO 10.7).

## 6. Commit e push

- Mensagem: `feat: initialize independent wedding invitation with gift registry`
- Branch: `main`
- Push: `git push -u origin main` (sem `--force`, sem `--all`).
- Verificação pós-push: hash remoto = hash local; upstream configurado; working tree limpo; visibilidade privada confirmada via `gh repo view` (se disponível) ou `git ls-remote`.

## 7. Pendências

- Infraestrutura definitiva (Firebase/Vercel independentes) — BLOCO 10.3.
- Decisão sobre `public/assets/` na produção — BLOCO 10.4.
- Rate limiting distribuído — BLOCO 10.7.
- Comprovação individual das vulnerabilidades críticas — antes do deploy público.
