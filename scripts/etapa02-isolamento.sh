#!/usr/bin/env bash
# ============================================================================
# ETAPA 02 — Isolamento da cópia (versão 2, pós-revisão técnica)
#
# Uso (Git Bash):
#   bash "scripts/etapa02-isolamento.sh" --dry-run   # planeja; nada é alterado
#   bash "scripts/etapa02-isolamento.sh" --execute   # executa de fato
#
# Passos (cada um com pré/pós-condição verificável):
#   1  Auditoria: diretório, toplevel, remote herdado, HEAD, estado das fontes
#   2  Cria o diretório de isolamento fora do projeto (acesso local restrito)
#   3  Backup do histórico Git HERDADO COMPLETO (movimento do .git para local
#      seguro + verificação de integridade + init do novo repo antes de mover)
#   4  Isolamento das credenciais (cópia + SHA-256 + tamanho; só então remove)
#   5  Isolamento dos backups reais (RSVPs) no histórico (mesmo protocolo)
#   6  Isolamento do vínculo Vercel (cópia verificada + remoção só da cópia)
#   7  Criar repositório PRIVADO MaiaAndrey31/convite-casamento-v2 (nunca
#      sobrescrever; se existir com divergência → aborta e pede autorização)
#   8  Configurar o remote origin exclusivo
#   9  Auditoria final (check-ignore, varredura de segredos, gitleaks se houver)
#
# NÃO faz: commit, push, deploy, qualquer operação em Firebase/Vercel
# originais, revogação de credenciais.
# ============================================================================
set -euo pipefail

# --- Caminhos (sem espaços literais no fonte; detecta raiz em tempo de execução)
PROJ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ISO_DEFAULT="${PROJ%/*}/_isolado-casamento-copia"   # irmão da raiz do projeto
REPO="convite-casamento-v2"
CONTA="MaiaAndrey31"
PROJ_ID_ORIGINAL="casamento-2d790"

MODE="${1:---help}"
case "$MODE" in
  --dry-run) DRY=1 ;;
  --execute) DRY=0 ;;
  *) echo "Uso: $0 --dry-run | --execute" >&2; exit 64 ;;
esac

TS="$(date -u +%Y%m%dT%H%M%SZ)"
ISO="$ISO_DEFAULT"
# Em dry-run: usa subpasta temporária de teste se o dir padrão já existir
[ "$DRY" = 1 ] && [ -e "$ISO" ] && ISO="$ISO/DRYRUN-$TS"

# Executa comando real em --execute; só imprime em --dry-run
run() {
  if [ "$DRY" = 1 ]; then
    echo "  [DRY] $*"
  else
    echo "  [RUN] $*"
    "$@"
  fi
}

# Cópia segura com verificação de integridade (tamanho + SHA-256), destino
# exclusivo (nunca sobrescreve). Só remove a origem após verificação idêntica.
# Uso: secure_copy_remove <arquivo-relativo-à-raiz> <subdir-iso>
secure_copy_remove() {
  local rel="$1" subdir="$2"
  local src="$PROJ/$rel"
  local base
  base="$(basename "$rel")"
  local dst="$ISO/$subdir/$base"
  if [ ! -f "$src" ]; then echo "  ok (ausente, nada a fazer): $rel"; return 0; fi
  run mkdir -p "$ISO/$subdir"
  # destino exclusivo com sufixo de timestamp se já existir
  if [ -e "$dst" ]; then
    dst="$ISO/$subdir/${base%.bak}.$TS.bak"
    echo "  AVISO: destino já existe; usando $dst (destino exclusivo)"
  fi
  run cp -p "$src" "$dst"
  # verificação de integridade (só roda de fato em --execute; em dry-run ignora)
  if [ "$DRY" = 0 ]; then
    [ -f "$dst" ] || { echo "  ERRO: cópia não existe: $dst" >&2; exit 1; }
    local h1 h2 s1 s2
    h1="$(sha256sum "$src" | cut -d' ' -f1)"
    h2="$(sha256sum "$dst" | cut -d' ' -f1)"
    s1="$(stat -c %s "$src")"
    s2="$(stat -c %s "$dst")"
    if [ "$h1" != "$h2" ] || [ "$s1" != "$s2" ]; then
      echo "  ERRO: integridade FALHOU para $rel — origem NÃO será removida" >&2
      exit 1
    fi
    run rm "$src"
    echo "  ISOLADO (verificado sha256+tamanho): $rel -> $dst"
  else
    echo "  [DRY] copiaria $rel -> $dst (e só removeria após sha256 idêntico)"
  fi
}

echo "============================================================"
echo "ETAPA 02 — Isolamento da cópia (modo: $([ "$DRY" = 1 ] && echo DRY-RUN || echo EXECUÇÃO))"
echo "  projeto: $PROJ"
echo "  iso:     $ISO"
echo "============================================================"

# --- PASSO 1: Auditoria ------------------------------------------------------
echo "[1/9] Auditoria pré-execução"
cd "$PROJ"
TOP="$(git rev-parse --show-toplevel 2>/dev/null || true)"
GD="$(git rev-parse --git-dir 2>/dev/null || true)"
CD="$(git rev-parse --git-common-dir 2>/dev/null || true)"
RM="$(git remote get-url origin 2>/dev/null || echo '(nenhum)')"
BR="$(git branch --show-current 2>/dev/null || echo '(sem branch)')"
HEAD="$(git rev-parse --short HEAD 2>/dev/null || echo '(sem commit)')"
echo "  toplevel:   $TOP"
echo "  git-dir:     $GD"
echo "  common-dir:  $CD"
echo "  remote:      $RM"
echo "  branch/HEAD: $BR @ $HEAD"
# Pré-condição: toplevel é exatamente a pasta da cópia (não original/worktree)
if [ "$(cygpath -u "$TOP")" != "$PROJ" ] && [ "$DRY" = 0 ]; then
  echo "  ERRO: toplevel divergente — abortando" >&2; exit 1
fi
# Estado das fontes sensíveis (sem imprimir conteúdo)
for f in .env.local .env.production.audit.local "${PROJ_ID_ORIGINAL}-firebase-adminsdk-fbsvc-76724de6e2.json" scripts/backups/rsvps-backup-2026-11-24T23-35-53-427Z.json .vercel/repo.json; do
  [ -e "$PROJ/$f" ] && echo "  presente: $f" || echo "  ausente:  $f"
done
# Variáveis de ambiente que apontariam para produção (só nome/definição)
for v in GOOGLE_APPLICATION_CREDENTIALS FIREBASE_SERVICE_ACCOUNT_JSON GCP_PROJECT GCLOUD_PROJECT; do
  if [ -n "${!v:-}" ]; then echo "  AVISO: variável $v DEFINIDA no ambiente (não será alterada; cuidado ao usar scripts admin)"; else echo "  ok: $v não definida"; fi
done
# Configurações do Firebase CLI (preservadas — fora do projeto)
for f in "$HOME/.config/configstore/firebase-tools.json" "$USERPROFILE/.config/configstore/firebase-tools.json"; do
  [ -f "$f" ] && echo "  Firebase CLI config presente (FORA do projeto, intocado): $f" || true
done

# --- PASSO 2: Diretório de isolamento ------------------------------------------
echo "[2/9] Diretório de isolamento (fora do git, acesso restrito)"
run mkdir -p "$ISO"
if [ "$DRY" = 0 ]; then
  mkdir -p "$ISO"
  chmod 700 "$ISO" 2>/dev/null || icacls "$ISO" /inheritance:r /grant:r "$(whoami | sed 's/.*\\//'):(OI)(CI)F" >/dev/null 2>&1 || echo "  AVISO: não foi possível restringir ACL (verifique manualmente)"
  echo "  ok: $ISO"
fi

# --- PASSO 3: Backup do histórico Git herdado COMPLETO ----------------------------
echo "[3/9] Preservação integral do .git herdado"
if [ -d "$PROJ/.git" ] && git -C "$PROJ" rev-parse --verify HEAD >/dev/null 2>&1; then
  # .git atual tem histórico => é o herdado; precisa ser preservado
  # 3a. Comprovar que o .git pertence exclusivamente à cópia
  if [ "$GD" != ".git" ] || [ "$CD" != "$GD" ]; then
    echo "  ERRO: .git não é diretório local exclusivo da cópia — abortando" >&2; exit 1
  fi
if [ "$(cygpath -u "$TOP")" != "$PROJ" ]; then
  echo "  ERRO: toplevel ($TOP) não é a raiz da cópia — abortando" >&2; exit 1
fi
  echo "  comprovado: .git local e exclusivo da cópia (git-dir=common-dir, toplevel = raiz)"
  GITBAK="$ISO/git-herdado-$TS"
  if [ "$DRY" = 0 ]; then
    # 3b. Inicializar NOVO repo em local temporário antes de mover o .git (janela mínima sem repo)
    NEWTMP="$ISO/novo-git-$TS"
    run git init -q -b main "$NEWTMP"
    # 3c. Mover .git completo para destino exclusivo
    if [ -e "$GITBAK" ]; then echo "  ERRO: destino de backup já existe: $GITBAK" >&2; exit 1; fi
    run mv "$PROJ/.git" "$GITBAK"
    # 3d. Verificar integridade do backup (objeto HEAD + fsck connectivity)
    HB="$(git --git-dir="$GITBAK" rev-parse --short HEAD 2>/dev/null || true)"
    FB="$(git --git-dir="$GITBAK" fsck --no-progress --connectivity-only >/dev/null 2>&1 && echo OK || echo FALHOU)"
    echo "  backup: $GITBAK | HEAD=$HB | fsck-connectivity=$FB"
    if [ -z "$HB" ] || [ "$FB" != "OK" ]; then
      echo "  ERRO: backup do .git não íntegro — abortando (novo repo em $NEWTMP preservado)" >&2
      exit 1
    fi
    # 3e. Mover o novo repo recém-init para a raiz (caminho já livre)
    if [ -e "$PROJ/.git" ]; then echo "  ERRO: .git reapareceu na raiz — abortando" >&2; exit 1; fi
    mv "$NEWTMP/.git" "$PROJ/.git"
    rmdir "$NEWTMP"
    echo "  novo repo independente inicializado (branch main, histórico vazio)"
  else
    echo "  [DRY] moveria $PROJ/.git -> $GITBAK (destino exclusivo, sem sobrescrita)"
    echo "  [DRY] verificaria HEAD + fsck --connectivity-only; só então faria git init -b main novo na raiz"
  fi
elif [ -d "$PROJ/.git" ]; then
  echo "  ok: .git atual é o NOVO repo vazio (já isolado em execução anterior) — nada a mover"
  ls -d "$ISO"/git-herdado-* 2>/dev/null || echo "  AVISO: .git novo sem backup herdado correspondente em $ISO — verificar!"
else
  echo "  AVISO: .git ausente — verificar backups em $ISO"
  ls -d "$ISO"/git-herdado-* 2>/dev/null || echo "  ERRO: .git ausente e nenhum backup encontrado no iso!"
fi

# --- PASSO 4: Credenciais ---------------------------------------------------------
echo "[4/9] Isolamento de credenciais (cópia verificada antes de remover)"
secure_copy_remove ".env.local" "credenciais"
secure_copy_remove ".env.production.audit.local" "credenciais"
secure_copy_remove "${PROJ_ID_ORIGINAL}-firebase-adminsdk-fbsvc-76724de6e2.json" "credenciais"
# Varredura por nomes não convencionais de service accounts/admin na raiz
if [ "$DRY" = 0 ]; then
  find "$PROJ" -maxdepth 1 -type f \( -iname '*adminsdk*' -o -iname '*service-account*' -o -iname '*secret*' -o -iname '*credential*' \) ! -name '.env.example' -print | while read -r x; do
    echo "  ATENÇÃO: arquivo sensível potencial na raiz: $(basename "$x") (revise manualmente)"
  done
fi

# --- PASSO 5: Backups reais de RSVPs ------------------------------------------------
echo "[5/9] Isolamento de backups reais (mesmo protocolo sha256)"
if [ "$DRY" = 0 ]; then
  shopt -s nullglob
  for f in "$PROJ"/scripts/backups/*.json; do
    secure_copy_remove "scripts/backups/$(basename "$f")" "backups"
  done
  shopt -u nullglob
  rmdir "$PROJ/scripts/backups" 2>/dev/null || true
else
  ls "$PROJ"/scripts/backups/*.json 2>/dev/null | while read -r f; do echo "  [DRY] isolaria: $(basename "$f")"; done
fi

# --- PASSO 6: Vínculo Vercel ----------------------------------------------------------
echo "[6/9] Isolamento do vínculo Vercel (só da cópia)"
if [ -d "$PROJ/.vercel" ]; then
  run mkdir -p "$ISO/vercel"
  if [ "$DRY" = 0 ]; then
    if [ -e "$ISO/vercel/repo.json" ]; then dst="$ISO/vercel/repo.json.$TS.bak"; else dst="$ISO/vercel/repo.json"; fi
    cp -p "$PROJ/.vercel/repo.json" "$dst"
    h1="$(sha256sum "$PROJ/.vercel/repo.json" | cut -d' ' -f1)"; h2="$(sha256sum "$dst" | cut -d' ' -f1)"
    [ "$h1" = "$h2" ] || { echo "  ERRO: cópia .vercel não íntegra — abortando" >&2; exit 1; }
    rm -rf "$PROJ/.vercel"
    echo "  Vercel: cópia verificada em $dst; vínculo removido SOMENTE da cópia"
  else
    echo "  [DRY] copiaria .vercel/repo.json -> $ISO/vercel/ (sha256) e removeria .vercel/ da cópia"
  fi
else
  echo "  ok: .vercel ausente (sem vínculo a remover)"
fi
[ -f "$PROJ/vercel.json" ] && echo "  AVISO: vercel.json presente — revisar antes do commit" || echo "  ok: sem vercel.json"
[ -d "$PROJ/.github" ] && echo "  AVISO: .github presente (CI) — auditar antes do commit" || echo "  ok: sem GitHub Actions"

# --- PASSO 7: Criar repositório privado -------------------------------------------------
echo "[7/9] Criando repositório privado $CONTA/$REPO (nunca sobrescrever)"
export PATH="$PATH:/c/Program Files/GitHub CLI"
if ! command -v gh >/dev/null 2>&1; then
  echo "  ERRO: gh CLI não encontrado — instale (winget install --id GitHub.cli)" >&2
  exit 1
fi
# Fallback de autenticação: usa a credencial já armazenada no Gerenciador de
# Credenciais do Git via GH_TOKEN — o valor NUNCA é impresso na saída.
GH_TOKEN_FALLBACK=""
if ! gh auth status >/dev/null 2>&1 && [ -z "${GH_TOKEN:-}" ]; then
  TOK="$(printf 'protocol=https\nhost=github.com\n' | git credential fill 2>/dev/null | sed -n 's/^password=//p')"
  if [ -n "$TOK" ]; then
    export GH_TOKEN="$TOK"
    GH_TOKEN_FALLBACK=1
    echo "  gh: sem 'gh auth login'; usando credencial armazenada no Git Credential Manager (GH_TOKEN, sem eco)"
  fi
fi
CONTA_ATUAL="$(gh api user --jq .login 2>/dev/null || echo '(falha ao autenticar)')"
echo "  conta autenticada: $CONTA_ATUAL"
if [ "$CONTA_ATUAL" != "$CONTA" ]; then
  echo "  DIVERGÊNCIA de conta — abortando conforme autorização" >&2
  [ -n "$GH_TOKEN_FALLBACK" ] && unset GH_TOKEN
  exit 1
fi
REPO_JA_EXISTE="$(gh repo view "$CONTA/$REPO" --json visibility,isPrivate --template '{{.visibility}} {{.isPrivate}}' 2>/dev/null || echo '')"
if [ -n "$REPO_JA_EXISTE" ]; then
  # Repositório criado por ESTA etapa (execução anterior bem-sucedida): ok prosseguir.
  # Qualquer outro estado (público, de outra origem) exige autorização do dono.
  case "$REPO_JA_EXISTE" in
    "PRIVATE true")
      echo "  repositório já existe e é PRIVADO (criado nesta etapa) — prosseguindo sem sobrescrever."
      ;;
    *)
      echo "  repositório JÁ EXISTE ($REPO_JA_EXISTE) — estado divergente; NÃO reutilizado nem sobrescrito."
      echo "  Abortando o passo 7; solicite autorização do dono." >&2
      [ -n "$GH_TOKEN_FALLBACK" ] && unset GH_TOKEN
      exit 3
      ;;
  esac
else
  if [ "$DRY" = 0 ]; then
    gh repo create "$CONTA/$REPO" --private --description "Convite de casamento v2 — desenvolvimento isolado (Lista de Presentes em andamento)"
    echo "  criado (sem --source/--push: nenhum código enviado)"
  else
    echo "  [DRY] repositório não existe; criaria: gh repo create $CONTA/$REPO --private (sem source, sem push)"
  fi
fi
[ -n "$GH_TOKEN_FALLBACK" ] && unset GH_TOKEN

# --- PASSO 8: Remote ----------------------------------------------------------------------
echo "[8/9] Configurando remote origin exclusivo"
if [ -d "$PROJ/.git" ]; then
  if git -C "$PROJ" remote get-url origin >/dev/null 2>&1; then
    run git -C "$PROJ" remote remove origin
  fi
  run git -C "$PROJ" remote add origin "https://github.com/$CONTA/$REPO.git"
  run git -C "$PROJ" remote -v
else
  echo "  [skip] novo .git ainda não inicializado (ver passo 3)"
fi

# --- PASSO 9: Auditoria final ---------------------------------------------------------------
echo "[9/9] Auditoria final (nenhum commit será criado)"
if [ "$DRY" = 0 ] && [ -d "$PROJ/.git" ]; then
  echo "-- check-ignore (cada arquivo sensível DEVE ser ignorado):"
  for f in .env.local .env.production.audit.local scripts/backups/x.json public/assets/001.jpeg \
           "${PROJ_ID_ORIGINAL}-firebase-adminsdk-fbsvc-76724de6e2.json" .vercel/x; do
    git -C "$PROJ" check-ignore -q "$f" && echo "  IGNORADO: $f" || echo "  ATENÇÃO: $f NÃO está ignorado"
  done
  git -C "$PROJ" check-ignore -q .env.example && echo "  ERRO: .env.example foi ignorado!" || echo "  ok: .env.example versionável"
  echo "-- arquivos que entrariam no 1º commit (contagem):"
  git -C "$PROJ" add -A --dry-run 2>/dev/null | wc -l
  echo "-- varredura de segredos no que entraria:"
  git -C "$PROJ" ls-files -o --exclude-standard | while IFS= read -r f; do
    [ -f "$PROJ/$f" ] || continue
    if grep -lEi "BEGIN (RSA |EC )?PRIVATE KEY|AIza[0-9A-Za-z_-]{35}|ghp_[A-Za-z0-9]{36}|sk=[A-Za-z0-9]{32,}" "$PROJ/$f" >/dev/null 2>&1; then
      echo "  SUSPEITO: $f"
    fi
  done
  echo "-- referência ao projeto original nos versionáveis:"
  git -C "$PROJ" ls-files -o --exclude-standard | while IFS= read -r f; do
    [ -f "$PROJ/$f" ] || continue
    if grep -lEi "${PROJ_ID_ORIGINAL}|MaiaAndrey31/Casamento\.git|amanda-andrey" "$PROJ/$f" >/dev/null 2>&1; then
      echo "  REFERÊNCIA: $f"
    fi
  done
  echo "-- gitleaks:"
  if command -v gitleaks >/dev/null 2>&1; then
    gitleaks detect --no-git --source "$PROJ" -q && echo "  gitleaks: limpo" || echo "  gitleaks: achados (ver saída acima)"
  else
    echo "  gitleaks não instalado (varredura acima é a alternativa)"
  fi
else
  echo "  [skip] auditoria final roda na execução real (novo .git ausente)"
fi

echo "============================================================"
if [ "$DRY" = 1 ]; then
  echo "DRY-RUN concluído. Nada foi alterado. Rode com --execute após revisão."
else
  echo "CONCLUÍDO. Próximos passos (SOMENTE com autorização do dono):"
  echo "  1. git status --short"
  echo "  2. git add -A && git commit"
  echo "  3. git push -u origin main"
fi
echo "============================================================"
