# Ambiente Local de Desenvolvimento — convite-casamento-v2

> ETAPA 03. Este guia permite reproduzir o ambiente em qualquer máquina,
> **sem nenhuma credencial real de produção**. Toda comunicação Firebase acontece
> exclusivamente com o Emulator Suite local (projeto `demo-convite-casamento-v2`).

## 1. Pré-requisitos

| Requisito | Versão testada | Observação |
|---|---|---|
| Node.js | 24.x | usado pelo projeto e pelo `--env-file` |
| Java (JDK) | 21 (LTS) | exigido pelo emulador Firestore |
| Firebase CLI | 15.x (`npm i -g firebase-tools`) | roda o Emulator Suite |
| Portas livres | 4000 (UI), 9099 (Auth), 8080 (Firestore), 3000 (app) | configuradas em `firebase.json` |

O Storage (porta 9199) está declarado no `firebase.json` mas não é usado
intensivamente; pode iniciar apenas `firestore,auth,ui`.

## 2. Ordem de inicialização

```bash
# 1) Suba o Emulator Suite (em um terminal):
npm run emulator:start

# 2) Em OUTRO terminal, popule os dados fictícios (idempotente):
npm run emulator:seed

# 3) Suba a aplicação:
npm run dev
```

- A aplicação lê `.env.local` (gerado a partir de `.env.example`, já no modo
  emulador). **Nunca** aponte `NEXT_PUBLIC_FIREBASE_PROJECT_ID` para
  `casamento-2d790` — o runtime rejeita explicitamente esse projeto.
- `npm run dev:local` é alias do dev (mantido para compatibilidade).

## 3. Credenciais de DESENVOLVIMENTO (fictícias)

| Item | Valor | Onde funciona |
|---|---|---|
| Painel admin | `http://localhost:3000/admin/login` | local |
| Login | `admin@demo.local` | somente emulador Auth |
| Senha | `demo-password-12345` | somente emulador Auth |
| Convite 1 (RSVP confirmado) | `/convite/demo-token-alfa-0001` | local |
| Convite 2 (sem RSVP) | `/convite/demo-token-bravo-0002` | local |
| Convite 3 (sem RSVP) | `/convite/demo-token-charlie-0003` | local |
| Emulator UI | `http://127.0.0.1:4000` | local |

Esses valores existem **apenas** em `scripts/emulator-seed.mjs` e `.env.local`
(ambos fora de qualquer deploy de produção). Não são credenciais reais.

## 4. Dados fictícios (`npm run emulator:seed`)

Determinísticos e idempotentes (IDs fixos `demo-*`; timestamp fixo):
evento `demo-evento-v2` (published), admin owner, 3 convites + 5 convidados,
1 RSVP confirmado com acompanhante, 1 solicitação de acompanhante extra pendente,
2 participantes especiais (noivo/noiva), 2 mesas + 2 atribuições, 1 check-in
exemplo, 2 recados (1 aprovado, 1 pendente).

**O seed recusa executar** (exit 1, antes de qualquer escrita) quando:
- `FIRESTORE_EMULATOR_HOST` não aponta para localhost;
- `NEXT_PUBLIC_USE_EMULATOR` ≠ `true`;
- o projeto não tem prefixo `demo-` ou é o original `casamento-2d790`;
- há credencial real no ambiente (service account/ADC).

## 5. Reiniciar o ambiente local

```bash
# Parar tudo (Ctrl+C no emulador e no dev). Limpar dados fictícios:
Remove-Item .emulator-data -Recurse -Force -ErrorAction SilentlyContinue
# (os dados em memória do emulador morrem ao encerrar o processo)
# Repetir: emulator:start → emulator:seed → dev
```

Não há comando destrutivo disponível fora do emulador: `firebase emulators:delete`
não existe e nenhum script do projeto se conecta a projeto remoto.

## 6. Falhas de configuração — como identificar

O runtime falha de forma **explícita** (sem fallback), com código e mensagem:

| Código de erro | Causa |
|---|---|
| `MISSING_PROJECT_ID` | `NEXT_PUBLIC_FIREBASE_PROJECT_ID` ausente |
| `FORBIDDEN_PROJECT` | projeto = `casamento-2d790` (infraestrutura original) |
| `INHERITED_CREDENTIALS` | service account/caminho do projeto original detectado |
| `EMULATOR_REQUIRES_DEMO_PROJECT` | `USE_EMULATOR=true` sem prefixo `demo-` |
| `ADMIN_MISSING_CREDENTIALS` | produção sem credencial explícita (ADC não é aceita) |
| `PROJECT_ID_MISMATCH` | credencial de um projeto ≠ `NEXT_PUBLIC_FIREBASE_PROJECT_ID` |
| `MISSING_EVENT_ID` / `FORBIDDEN_EVENT_ID` | evento ausente ou = evento de produção |
| `MISSING_TOKEN_SALT` | `TOKEN_SALT` ausente (hash de token exige sal) |

Lógica e testes: `src/lib/firebase/env.ts` + `src/lib/firebase/env.test.ts`.

## 7. Como executar testes

```bash
npm run test               # suíte unitária (274 testes)
npm run test:integration   # testes de integração simulada
npm run typecheck          # tsc --noEmit
npm run lint               # eslint
npm run build              # next build (não acessa Firebase)
```

Os testes de isolamento (`env.test.ts`) fazem spawn REAL do seed com ambiente
hostil e comprovam o bloqueio — sem nenhuma tentativa de conexão remota.

## 8. Ambientes futuros (preview/produção)

- **Preview/staging e produção** exigirão um NOVO projeto Firebase, criado apenas
  com autorização específica do dono. Ao chegar lá: preencher
  `FIREBASE_SERVICE_ACCOUNT_JSON` (novo projeto), manter o validador de
  `env.ts` ativo e revisar `NEXT_PUBLIC_SITE_URL` por ambiente.
- **Imagens** (`public/assets/`): ficam fora do versionamento até autorização;
  no deploy, o diretório precisa existir no ambiente de build (ver roadmap).
