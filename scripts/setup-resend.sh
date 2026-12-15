#!/usr/bin/env bash
# Sets the transactional email (apps/web/lib/email.ts): RESEND_API_KEY, EMAIL_FROM and, for local work, RESEND_DEV_TO.
#
#   cd ~/projects/pylab && git pull && bash scripts/setup-resend.sh
#
# The key is read without echo and never printed, logged or written to the repository: it goes only to the Vercel
# project (Production, Preview, Development; sensitive where Vercel allows it) and to apps/web/.env.local
# (git-ignored, read by `next dev`), plus the root .env.local when there is one.
# Without --from the sender is Resend's test address, which delivers only to the email of the Resend account. In
# production pass --from 'PyLab <noreply@pylab.ldglab.dev>', the domain verified in the EU region (deploy-runbook.md, step 4).
# Options: --from ADDRESS, --local-only (skip Vercel), --vercel-only (skip the local files).
set -euo pipefail

FROM="PyLab <onboarding@resend.dev>"
TARGETS=(production preview development)

do_vercel=1
do_local=1
while [ $# -gt 0 ]; do
  case "$1" in
    --from) FROM="${2:?--from vuole un indirizzo}"; shift ;;
    --local-only) do_vercel=0 ;;
    --vercel-only) do_local=0 ;;
    *) echo "Opzione sconosciuta: $1" >&2; exit 2 ;;
  esac
  shift
done

# The repository: the current folder if it is one, else the one this script sits in.
[ -f pnpm-workspace.yaml ] || cd "$(dirname "$0")/.."
[ -f pnpm-workspace.yaml ] || { echo "Lancialo dalla cartella del repository pylab." >&2; exit 1; }

printf 'Incolla la chiave API Resend (non viene mostrata) e premi Invio: '
IFS= read -rs KEY
echo
KEY="${KEY//[[:space:]]/}"
[ -n "$KEY" ] || { echo "Nessuna chiave inserita." >&2; exit 1; }

# Outside production every email goes to this address (apps/web/lib/email.ts); with the test sender it must be the
# Resend account's own email. Empty: emails are printed to the server console.
printf "Email del tuo account Resend, dove arrivano le mail in locale (Invio per saltare): "
IFS= read -r DEV_TO
DEV_TO="${DEV_TO//[[:space:]]/}"

# A free call (list of domains) to check the key before saving it anywhere. The key goes through stdin, not argv.
# A send-only key is refused here with "restricted_api_key": that still means the key exists.
body=$(printf 'Authorization: Bearer %s\n' "$KEY" |
  curl -sS -w '\n%{http_code}' -H @- https://api.resend.com/domains 2>/dev/null || true)
status="${body##*$'\n'}"
if [ "$status" = 200 ] || printf '%s' "$body" | grep -q restricted_api_key; then
  echo "Chiave valida."
elif [ "$status" = 400 ] || [ "$status" = 401 ] || [ "$status" = 403 ]; then
  echo "Resend non accetta la chiave (HTTP $status). Niente è stato salvato." >&2
  exit 1
else
  echo "Non riesco a verificare la chiave (HTTP $status): la salvo comunque."
fi

if [ "$do_vercel" = 1 ]; then
  command -v vercel >/dev/null || { echo "Manca la CLI di Vercel (npm i -g vercel)." >&2; exit 1; }
  [ -f .vercel/project.json ] || { echo "Cartella non collegata a Vercel: lancia prima 'vercel link'." >&2; exit 1; }
  failed=0
  add() { # name, value, environment, then extra flags; the value goes on stdin, never on argv
    local name="$1" value="$2" target="$3"
    shift 3
    # Vercel CLI 64.6+: --environment, all Preview branches, overwrite without prompting.
    printf '%s' "$value" | vercel env add "$name" --environment "$target" "$@" --force --yes >/dev/null 2>&1 && return 0
    # Older CLIs: positional environment, after removing the old value.
    vercel env rm "$name" "$target" -y >/dev/null 2>&1 || true
    printf '%s' "$value" | vercel env add "$name" "$target" "$@" >/dev/null 2>&1
  }
  for target in "${TARGETS[@]}"; do
    ok=1
    # The key sensitive where Vercel allows it: nobody can read it back from the dashboard.
    add RESEND_API_KEY "$KEY" "$target" --sensitive || add RESEND_API_KEY "$KEY" "$target" || ok=0
    add EMAIL_FROM "$FROM" "$target" --no-sensitive || add EMAIL_FROM "$FROM" "$target" || ok=0
    # Only Development: preview and production builds run with NODE_ENV=production and send to the real recipient.
    if [ "$target" = development ] && [ -n "$DEV_TO" ]; then
      add RESEND_DEV_TO "$DEV_TO" "$target" --no-sensitive || add RESEND_DEV_TO "$DEV_TO" "$target" || ok=0
    fi
    if [ "$ok" = 1 ]; then
      echo "Vercel ($target): configurato."
    else
      echo "Vercel ($target): non riuscito. Aggiungile dal pannello: Settings → Environment Variables." >&2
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
    grep -vE "^(RESEND_API_KEY|EMAIL_FROM|RESEND_DEV_TO)=" "$file" >"$tmp" || true
    {
      echo "RESEND_API_KEY=${KEY}"
      echo "EMAIL_FROM='${FROM}'"
      [ -z "$DEV_TO" ] || echo "RESEND_DEV_TO=${DEV_TO}"
    } >>"$tmp"
    mv "$tmp" "$file"
    chmod 600 "$file"
    echo "File locale $file: configurato."
  done
fi

unset KEY
echo "Fatto. Mittente: ${FROM}. In produzione vale dal prossimo deploy; in locale riavvia il server (pnpm dev)."
if [[ "$FROM" == *onboarding@resend.dev* ]]; then
  echo "Con il mittente di prova Resend consegna solo all'email del tuo account Resend: le altre vengono rifiutate."
fi
[ "${failed:-0}" = 0 ] || exit 1
