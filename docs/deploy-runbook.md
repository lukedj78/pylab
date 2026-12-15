# Runbook del deploy

Il percorso dal repository a PyLab online, adattato dal runbook di Fluently. Quello che richiede Luca (account,
chiavi nuove, DNS) è segnato **[Luca]**; il resto sono comandi da lanciare dal Mac nella cartella del repository.
Mai valori in questo file né in chat: i segreti vanno su stdin (`printf '%s' "$X" | vercel env add NOME <env>
--sensitive`) o con gli script in `scripts/`.

Riferimenti: `.env.example` (tutte le variabili, con cosa fanno), `.workflow/PRD.md` (regioni, beta su invito,
sandbox).

L'infrastruttura si crea nello Sprint 1, insieme allo scaffold, così la sandbox di Vercel e il database reale si
provano da subito. Lo Sprint 3 aggiunge solo l'apertura della beta (dominio, inviti, smoke test in produzione).

## 1. Vercel

1. `vercel whoami` e `vercel teams ls`: stesso team di Fluently, progetto separato.
2. `vercel project add pylab`, poi `vercel link --yes --project pylab` dalla radice del repository.
3. Impostazioni del progetto: **Root Directory** `apps/web`, framework Next.js, Node 24, install `pnpm install
   --frozen-lockfile`. Le funzioni vanno in **fra1**: lo dice già `apps/web/vercel.json` (`regions`).
4. Collega il repository Git solo dopo le variabili (passo 5), così nessun deploy parte senza.

## 2. Neon (Postgres UE)

1. `vercel integration add neon -m region=aws-eu-central-1 -m auth=false`. La regione non si cambia dopo: controlla
   che `PGHOST` contenga `eu-central-1`.
2. Produzione usa il branch principale; Development e Preview usano un database separato (branch `dev`, oppure una
   seconda risorsa `pylab-db-dev` collegata solo a quegli ambienti). Mai dati di sviluppo in produzione.
3. `DATABASE_URL_UNPOOLED` è il proprietario e serve solo alle migrazioni.

## 3. Migrazioni e ruolo app_rls

`DATABASE_URL` si collega come proprietario: va bene così. Ogni query sui dati degli utenti passa da `withUser`, che
fa `SET LOCAL ROLE app_rls` (NOSUPERUSER NOBYPASSRLS), quindi la sicurezza a livello di riga vale sempre.

```bash
vercel env pull .env.production.local --environment=production
set -a; . ./.env.production.local; set +a
pnpm --filter @pylab/db db:migrate    # come proprietario; la 0000 crea app_rls
pnpm --filter @pylab/db db:status     # deve dire "0 pending" e il controllo app_rls ok
rm .env.production.local
```

Lo stesso con `--environment=development` per il database di sviluppo. Le migrazioni vanno applicate **prima** di
promuovere il codice che le usa; sono solo additive. `db:seed` non va mai lanciato in produzione.

**In produzione le migrazioni partono da sole a ogni deploy.** Nella build di Vercel con `VERCEL_ENV=production`,
`apps/web/scripts/migrate-on-deploy.mjs` lancia `db:migrate` (come proprietario, `DATABASE_URL_UNPOOLED`) e poi
`db:status` prima di `next build`: se una delle due fallisce, la build fallisce e resta online il deploy precedente.
Le variabili arrivano alla build tramite `turbo.json` (`VERCEL_ENV` nell'hash, gli URL del database in
`passThroughEnv`). I comandi qui sopra restano per il database di sviluppo e per un controllo a mano. Il motivo: il
14 dicembre 2026 il codice che leggeva le tabelle delle migrazioni 0002–0006 è andato online su un database che non le
aveva, e tutte le pagine da loggato davano errore.

## 4. Email: Resend nella regione UE

Il mittente di produzione è `PyLab <noreply@pylab.ldglab.dev>`, sul dominio verificato in Resend. Il mittente di prova
`PyLab <onboarding@resend.dev>` (valore di partenza di `scripts/setup-resend.sh`) consegna solo all'email
dell'account Resend: basta in locale, non per gli invitati.

**[Luca]** Fatto il 15 dicembre 2026:

1. resend.com → Domains → Add domain → `pylab.ldglab.dev`, regione **Ireland (eu-west-1)**.
2. Record DNS con **Auto configure** (il DNS di `ldglab.dev` sta su Vercel, quindi SPF, DKIM e MX di invio si
   aggiungono da soli; in alternativa `vercel dns add ldglab.dev …` con i valori di *Manual setup*). Il dominio deve
   passare a *Verified*, con SPF e DKIM verdi.
3. API Keys → chiave **Sending access** limitata a `pylab.ldglab.dev`.
4. `bash scripts/setup-resend.sh --from 'PyLab <noreply@pylab.ldglab.dev>'`: chiede la chiave senza mostrarla, la
   verifica e la mette su Vercel (`RESEND_API_KEY`, `EMAIL_FROM`).
5. Nuovo deploy (il job orario) e invito di prova a un indirizzo esterno da I2, dopo aver impostato gli URL del passo 7
   (il link dell'invito usa `BETTER_AUTH_URL`): l'email arriva, il link apre A4 sul dominio nuovo e il codice di accesso
   arriva.

Altro dominio di invio: stessi passi con il nuovo dominio. Resend lascia sul piano gratuito un numero limitato di
domini: se il limite è raggiunto, togli un dominio che non serve più o passa a un piano a pagamento.

## 5. Variabili

| Variabile | Ambienti | Valore |
|---|---|---|
| `BETTER_AUTH_SECRET` | tutti, diverso in produzione | `openssl rand -base64 32`, su stdin |
| `BETTER_AUTH_URL` | solo Production | `https://<dominio>` (in Preview resta vuota: si usa l'URL del deploy) |
| `NEXT_PUBLIC_APP_URL` | Production | `https://<dominio>` |
| `CRON_SECRET` | Production, Preview | `openssl rand -base64 32`, su stdin |
| `ADMIN_EMAILS` | tutti | l'email di Luca (admin fisso) |
| `SIGNUP_MODE` | Production, Preview | `invite` |
| `RESEND_API_KEY`, `EMAIL_FROM` | tutti | vedi passo 4 |
| `DATA_RETENTION_DAYS` | Production | `180` |
| `AI_ANTHROPIC_MONTHLY_BUDGET_USD`, `AI_BUDGET_WARN_AT` | Production | `50`, `0.8` |
| `ACCESS_MODE`, `PAYMENTS_PROVIDER` | — | non impostarle: beta gratuita, nessun pagamento |

**Modelli.** Su Vercel l'AI Gateway funziona con il token OIDC del progetto: nessuna chiave serve per partire.
**[Luca]** Chiave Anthropic diretta, come in Fluently (workspace "PyLab" con limite di spesa): `bash
scripts/setup-anthropic-key.sh` la chiede senza mostrarla, la verifica e la mette su Vercel (Production, Preview,
Development, sensitive dove Vercel lo permette) e nei file locali. Con la chiave il router (`@pylab/agent-kit`,
`AI_PROVIDER=auto`) chiama prima Anthropic, per spendere il credito API mensile, e passa al Gateway su errori di credito,
limiti, interruzioni o budget finito (`AI_ANTHROPIC_MONTHLY_BUDGET_USD`). Dopo il deploy, ogni chiamata scrive una riga
`[ai-spend]` con `provider` (`anthropic` o `gateway`) e `fallback`; la pagina admin Spesa AI li somma per provider.
`bash scripts/setup-ai-gateway.sh` aggiunge invece una chiave Gateway (voce live e uso locale).

**Sandbox di Vercel.** `vercel env pull apps/web/.env.local --environment=development` porta `VERCEL_OIDC_TOKEN`
(scade dopo 12 ore: rilancia il pull). Poi `pnpm --filter @pylab/sandbox test:live` prova la sandbox vera (35+ test di sicurezza, in `LIVE-LIMITS` i limiti misurati). Si lancia in locale sul Mac prima di ogni release che tocca la sandbox, come le eval: nessun secret Vercel su GitHub. Dopo il deploy, `CRON_SECRET=… node scripts/smoke.mjs <url>` prova la sandbox dall'app online.

Controllo: `vercel env ls` deve elencare le variabili sopra (nomi, non valori).

## 6. Deploy

1. Collega il repository (`vercel git connect`, branch di produzione `main` nelle impostazioni di Vercel: non serve
   cambiarlo). I push non fanno deploy (`git.deploymentEnabled: false` in `apps/web/vercel.json`).
   **Deploy raggruppati.** Un merge su `main` non va online da solo. Ogni ora Claude lancia sul Mac di Luca
   `apps/web/scripts/promote-production.mjs`, con la CLI di Vercel già collegata lì: nessun token su GitHub. Lo script
   prende l'ultimo commit di `main` con la suite completa della CI verde e, se la produzione non ce l'ha ancora, lo mette
   online con `vercel deploy --prod` da una cartella di lavoro temporanea (le migrazioni partono dalla build); poi sposta
   il branch `production`, che segna solo cosa è online. Se il deploy fallisce il segno resta dov'era e l'ora dopo si
   riprova. A Mac spento la CI di `main` non gira, quindi non c'è nulla di nuovo da mettere online. Il 14 dicembre 2026
   ogni merge faceva un deploy, i limiti del piano gratuito si sono esauriti e le correzioni già su `main` sono rimaste
   offline.
   **Deploy subito:** `DEPLOY_HEAD=true` mette online l'ultimo commit di `main` anche senza la suite completa (un
   hotfix). A mano, dal Mac: `GH_TOKEN="$(gh auth token)" GITHUB_REPOSITORY=lukedj78/pylab VERCEL_CLI="$(command -v vercel)"
   VERCEL_ORG_ID=team_a1AoTPgBQELMXpA0SfrkJAxm VERCEL_PROJECT_ID=prj_VkkIqitlSrNNWtlbRE2Kx79OCvgq node
   apps/web/scripts/promote-production.mjs`. Evita `vercel deploy --prod` a mano: il segno non si sposterebbe e il giro
   orario potrebbe rimettere online un commit verde più vecchio. Per una preview: `vercel deploy`.
2. Smoke test:
   ```bash
   node scripts/smoke.mjs https://<url-della-preview>    # con Deployment Protection: VERCEL_AUTOMATION_BYPASS_SECRET=…
   node scripts/smoke.mjs https://<dominio>
   ```
   Controlli: health del database come `app_rls`, landing, header di sicurezza, redirect al login,
   API di auth, cron che rifiuta senza segreto e, con `CRON_SECRET=…`, la sandbox vera (`/api/health/sandbox`: test nascosti,
   limiti di tempo e memoria, rifiuto dei socket; avvia sandbox reali, qualche secondo). Uscita 0 se passano tutti.
3. Cron: in Vercel → Settings → Cron Jobs deve comparire `/api/cron/daily` alle 03:00 UTC.

## 7. Dominio e passkey [Luca]

Il dominio di produzione è `https://pylab.ldglab.dev` (scelto da Luca il 15 dicembre 2026, sottodominio di
`ldglab.dev`, che ha il DNS su Vercel). `pylab-dev.vercel.app` resta sul progetto e rimanda lì con un redirect 308.

**Attenzione al jolly.** Il sito risponde prima grazie al record `*` di `ldglab.dev`, ma appena Resend aggiunge record
sotto `pylab` (DKIM, `send.pylab`, `rsend.pylab`) il jolly non vale più per quel nome e il sito sparisce. Serve il
record esplicito che Vercel indica in *Domains*: `vercel dns add ldglab.dev pylab CNAME <valore mostrato da Vercel>`
(oggi `518c0734ea8aa6ba.vercel-dns-017.com`). Dopo ogni modifica al DNS rilancia lo smoke test sul dominio.

```bash
vercel domains add pylab.ldglab.dev                          # progetto pylab, Production
printf 'https://pylab.ldglab.dev' | vercel env add BETTER_AUTH_URL --environment production --force --yes
printf 'https://pylab.ldglab.dev' | vercel env add NEXT_PUBLIC_APP_URL --environment production --force --yes
```

Poi il deploy (il giro orario di Claude, passo 6) e lo smoke test sul dominio nuovo. Il redirect da `pylab-dev.vercel.app` si
imposta **dopo** quel deploy, cioè quando l'app online usa già il dominio nuovo: prima, un redirect romperebbe
l'accesso con le passkey e il codice.

**Passkey.** Sono legate al dominio (`rpID` = `pylab.ldglab.dev`): quelle create su `pylab-dev.vercel.app` non valgono
sul dominio nuovo. Dopo il deploy Luca registra una passkey dalla pagina Account ("Aggiungi una passkey") sul dominio nuovo; nel frattempo
l'accesso è con il codice via email. Verifica dell'invito: un indirizzo non invitato riceve `403 INVITE_ONLY`.

## 8. Tornare indietro

- Codice: Vercel → Deployments → il deploy precedente → "Promote to Production".
- Database: migrazioni solo additive; Neon tiene la storia per il point-in-time restore.

## 9. CI: due livelli sul runner unico

La CI gira su un solo runner (il Mac di Luca), quindi i job si mettono in coda. Una suite completa dura circa 19 minuti, una PR 2: farla a ogni merge allungava la coda senza fine. Il workflow `ci.yml` ha quindi due livelli, con lo stesso job `verify`:

- **Pull request e push su `main`** (veloce, 2-5 minuti): lint, controllo dei confini, agente su modello finto, `turbo typecheck test --affected` (typecheck e test unitari solo dei pacchetti toccati e di quelli che ne dipendono), `items:eval` se cambiano curriculum o sandbox, e gli e2e delle sole aree toccate. Quali sono lo decide `scripts/ci-scope.mjs` (file toccato → spec; documenti e test unitari: nessun browser; lockfile, config e helper degli e2e: tutti gli spec; nessuna regola: `smoke` e `a11y`). Una nuova push alla PR annulla il run precedente; i run su `main` non si annullano a vicenda.
- **Suite completa** (una volta a notte, circa le 2, e a richiesta con `gh workflow run ci.yml --ref main`): typecheck di tutto, `items:eval`, coverage con soglie, tutti gli e2e con coverage unita. Un run nuovo annulla quello vecchio. **Il deploy in produzione segue questo run**: `promote-production.mjs` prende l'ultimo commit con la suite completa verde. Per un rilascio subito si lancia la suite a richiesta (circa 19 minuti); per un fix urgente c'è `DEPLOY_HEAD=true`.

Soglie di coverage (righe), tutte nella suite completa:

- unit, per pacchetto (`vitest.config.ts`): logica di livello 95 (branch 85), services 90/75, db 85/72, lib e agent di `apps/web` 70/70;
- unit + e2e uniti (`scripts/coverage-merge.mjs --min 92`): totale almeno 92%, misurato a 94,1%;
- e2e da soli (`--min-e2e 65`): almeno 65%, misurato a 68,2% (14 dicembre 2026). Si alzano quando i valori reali salgono, mai per far passare un calo.

Regola: se `main` diventa rosso (il giro veloce o la suite della notte), si sistema subito, prima di unire altro.
