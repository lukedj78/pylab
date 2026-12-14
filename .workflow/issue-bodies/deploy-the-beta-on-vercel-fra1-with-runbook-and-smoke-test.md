Sprint 3 — Test d'ingresso, esame e beta online · priority: P1 · Epic Edges and release. Mette la beta online: senza il deploy in fra1 nessun invitato può usare PyLab, e le task dello Sprint 4 arrivano in produzione su questa base.

**Cosa fare:** preparare l'ambiente di produzione su Vercel in fra1 con il branch Neon UE, il cron e lo smoke test dopo ogni deploy; scrivere il runbook in `docs/`. La task è affidata allo skill `vercel-deploy`.
Riferimento: [tasks.md#L256](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L256)

## Cosa è stato deciso

- **Dove** — Vercel in fra1, con runbook e smoke test ([PRD.md#L144](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L144)); runbook e smoke test si riusano da Fluently ([PROJECT.md#L45](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PROJECT.md#L45)).
- **Database** — Neon in regione UE (Francoforte) con branch dev separato ([PRD.md#L138](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L138)).
- **Beta su invito** — `SIGNUP_MODE=invite`, `ADMIN_EMAILS`; niente piano Vercel Pro né Stripe live finché non si apre al pubblico ([PRD.md#L148](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L148)).
- **Sandbox server** — sandbox di Vercel in fra1, rete deny-all, 5 secondi e 128 MB ([PRD.md#L149](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L149)); la porta è nella PR #1.
- **Pagamenti** — `PAYMENTS_PROVIDER=none` e UI di abbonamento dietro un flag spento ([PRD.md#L150](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L150)).
- **Repository** — privato `lukedj78/pylab`, serve per CI con GitHub Actions e deploy ([PRD.md#L152](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L152)).
- **Obiettivo dello sprint** — beta online con deploy in fra1 e smoke test ([sprints.md#L39](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/sprints.md#L39)).
- *Proposta* — il cron esegue il job di conservazione delle consegne di **Store code submissions with derived verdicts** (#23) ([tasks.md#L129](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L129)); tasks.md dice solo "cron".

## Criteri di accettazione

- [ ] Ambiente di produzione su Vercel in fra1 con il branch Neon UE e il cron.
- [ ] Smoke test verde sull'URL di produzione dopo il deploy.
- [ ] Runbook in `docs/`.
- [ ] Registrazione solo su invito attiva in produzione.

## File probabilmente coinvolti

- `apps/web/vercel.json`
- `docs/runbook.md`

## Dipendenze

- Prima: **Scaffold the monorepo from the Fluently template** (#5, PR #3 già su main), **Add the sandbox package with Pyodide and Vercel Sandbox runners** (#6, PR #1), **Build the beta landing, sign-in and code pages** (#12), **Build the invite flow and the admin users and invites pages** (#14), **Store code submissions with derived verdicts** (#23).
- Dopo: le task dello Sprint 4 vanno in produzione con questo flusso.

## Schermate coinvolte

Nessuna: è una task di infrastruttura senza interfaccia.

## Fatto per la verifica

- [ ] Eseguita con lo skill `vercel-deploy`.
- [ ] Smoke test verde sull'URL di produzione.
- [ ] Runbook in `docs/` rivisto.
- [ ] Un indirizzo non invitato non riesce a registrarsi in produzione.

Stima: 3 punti (circa un giorno) · Fonti: PRD.md, PROJECT.md, sprints.md, tasks.md
