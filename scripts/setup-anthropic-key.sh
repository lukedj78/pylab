#!/usr/bin/env bash
# Sets ANTHROPIC_API_KEY: with it the model router (packages/agent-kit) calls Anthropic directly first, which spends the
# monthly API credit, and falls back to the Vercel AI Gateway on credit, rate-limit, outage or budget errors
# (AI_FALLBACK, AI_ANTHROPIC_MONTHLY_BUDGET_USD). Without it everything goes through the Gateway.
#
#   cd ~/projects/pylab && git pull && bash scripts/setup-anthropic-key.sh
#
# The key is read without echo and never printed, logged or written to the repository: it goes only to the Vercel
# project (Production, Preview, Development; sensitive where Vercel allows it) and to apps/web/.env.local
# (git-ignored, read by `next dev`), plus the root .env.local when there is one (`pnpm ai:spend`).
# Options: --local-only (skip Vercel), --vercel-only (skip the local files).
set -euo pipefail

NAME="ANTHROPIC_API_KEY"
TARGETS=(production preview development)

do_vercel=1
do_local=1
for arg in "$@"; do
  case "$arg" in
    --local-only) do_vercel=0 ;;
    --vercel-only) do_local=0 ;;
    *) echo "Opzione sconosciuta: $arg" >&2; exit 2 ;;
  esac
done

# The repository: the current folder if it is one, else the one this script sits in.
[ -f pnpm-workspace.yaml ] || cd "$(dirname "$0")/.."
[ -f pnpm-workspace.yaml ] || { echo "Lancialo dalla cartella del repository pylab." >&2; exit 1; }

printf 'Incolla la chiave Anthropic (non viene mostrata) e premi Invio: '
IFS= read -rs KEY
echo
KEY="${KEY//[[:space:]]/}"
[ -n "$KEY" ] || { echo "Nessuna chiave inserita." >&2; exit 1; }

# A free call (credit balance) to check the key before saving it anywhere. The key goes through stdin, not argv.
status=$(printf 'x-api-key: %s\n' "$KEY" |
  curl -sS -o /dev/null -w '%{http_code}' -H @- -H 'anthropic-version: 2023-06-01' https://api.anthropic.com/v1/models || true)
case "$status" in
  200) echo "Chiave valida." ;;
  401) echo "Anthropic non accetta la chiave (HTTP 401). Niente è stato salvato." >&2; exit 1 ;;
  *) echo "Non riesco a verificare la chiave (HTTP $status): la salvo comunque, controlla la chiave nella Console Anthropic." ;;
esac

if [ "$do_vercel" = 1 ]; then
  command -v vercel >/dev/null || { echo "Manca la CLI di Vercel (npm i -g vercel)." >&2; exit 1; }
  [ -f .vercel/project.json ] || { echo "Cartella non collegata a Vercel: lancia prima 'vercel link'." >&2; exit 1; }
  failed=0
  # A target that fails here (Preview asks for a Git branch on some CLI versions) does not stop the others.
  add() { # environment, then extra flags; the key goes on stdin, never on argv
    local target="$1"
    shift
    # Vercel CLI 64.6+: --environment, all Preview branches, overwrite without prompting.
    printf '%s' "$KEY" | vercel env add "$NAME" --environment "$target" "$@" --force --yes >/dev/null 2>&1 && return 0
    # Older CLIs: positional environment, after removing the old value.
    vercel env rm "$NAME" "$target" -y >/dev/null 2>&1 || true
    printf '%s' "$KEY" | vercel env add "$NAME" "$target" "$@" >/dev/null 2>&1
  }
  for target in "${TARGETS[@]}"; do
    # Sensitive where Vercel allows it: nobody can read it back from the dashboard.
    if add "$target" --sensitive || add "$target"; then
      echo "Vercel ($target): configurato."
    else
      echo "Vercel ($target): non riuscito. Aggiungila dal pannello: Settings → Environment Variables." >&2
      failed=1
    fi
  done
fi

if [ "$do_local" = 1 ]; then
  files=(apps/web/.env.local)
  [ -f .env.local ] && files+=(.env.local)
  for file in "${files[@]}"; do
    touch "$file"
    chmod 600 "$file"
    tmp=$(mktemp)
    grep -vE "^${NAME}=" "$file" >"$tmp" || true
    echo "${NAME}=${KEY}" >>"$tmp"
    mv "$tmp" "$file"
    chmod 600 "$file"
    echo "File locale $file: configurato."
  done
fi

unset KEY
echo "Fatto. In produzione vale dal prossimo deploy; in locale riavvia il server (pnpm dev)."
[ "${failed:-0}" = 0 ] || exit 1
