# Production Readiness — Preparação para Publicação (ETAPA 09.8)

Data: 2026-12-21 · Status: **plano — nenhuma alteração remota executada**.

## 1. Infraestrutura independente

- Novo projeto Firebase (não usar `casamento-2d790` nem `casamento-amanda-andrey`).
- Novo projeto Vercel (não usar `casamento-amanda-andrey`).
- Variáveis de ambiente: copiar `.env.example` → `.env.local` com valores do novo projeto; nunca versionar `.env.local`.
- Firebase Authentication + Firestore (rules e índices já em `firestore.rules` / `firestore.indexes.json`).
- Domínio próprio configurado na Vercel após aprovação.

## 2. Imagens

- `public/assets/` está fora do versionamento (fotos pessoais). Decisão pendente: autorizar versionamento ou migrar para Firebase Storage com `next/image` `remotePatterns` já configurados.
- Fallback: se a pasta não existir no build, o site renderiza sem fotos (componentes têm fallback). Não publicar fotos sem autorização.

## 3. Rate limiting

- Controles atuais são em memória (por processo). Em serverless com múltiplas instâncias, o limite é por instância — suficiente para operações públicas atuais, mas não distribuído.
- Classificação: P3. Solução futura: contador em Firestore (`events/{id}/usageCounters`) com incremento transacional, ou Redis se adotado.

## 4. Dados existentes

- Estratégia: exportar do Firebase original via Admin SDK com credenciais explícitas; preservar IDs e relacionamentos (eventos, convites, tokens hash, RSVP, acompanhantes, mesas, check-ins, recados, galeria, configurações).
- Não executar migração nesta etapa. Não copiar dados reais para o emulador.

## 5. Git

- Repositório independente: `MaiaAndrey31/convite-casamento-v2` (privado, sem histórico herdado).
- `.gitignore` cobre `.env.*`, `public/assets/`, `playwright-report/`, `test-results/`, `node_modules/`, `.next/`.
- Nenhum commit/push executado na ETAPA 09 (aguardando autorização).

## 6. Rollback

- Manter o deploy anterior na Vercel (promover o anterior se necessário).
- Backup do Firestore antes de qualquer migração (`firebase firestore:export`).
- Reverter `git` para o commit anterior se houver regressão.

## 7. Checklist de publicação

- [ ] Aprovação do dono (parecer da ETAPA 09).
- [ ] Novo projeto Firebase + Vercel criados.
- [ ] Seed de produção executado com dados reais.
- [ ] `npm run test:e2e` verde no ambiente de staging.
- [x] Commit + push autorizados (BLOCO 10.2 — `docs/implementation/etapa10.2-relatorio-git.md`).
