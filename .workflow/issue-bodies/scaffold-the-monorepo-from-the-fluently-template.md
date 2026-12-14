Sprint 1 — Fondamenta · priority: P1 · Epic Setup. È la base di tutto: ogni altra issue lavora dentro questo monorepo. Il lavoro è già in main con la PR #3 (merged); resta da confermare i criteri qui sotto e chiudere.

**Cosa fare:** creare il monorepo PyLab dal template di Fluently: turborepo + pnpm, i pacchetti `contracts`, `config`, `db` con RLS, `auth`, `agent-kit`, `billing` nascosto dietro la sua porta, e l'app `apps/web` con next-intl.
Riferimento: [tasks.md#L9](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L9)

## Cosa è stato deciso

- **Monorepo** — turborepo + pnpm, una sola app `apps/web` (Next.js 16, React 19, App Router), Node 24, TypeScript, Biome, Vitest, Playwright; confini tra pacchetti imposti da `boundaries.json` in CI ([PRD.md#L136](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L136)).
- **Riuso da Fluently** — monorepo, `contracts`, `config`, `db`, `auth`, `agent-kit`, `billing`, `services`, `email-templates`, CI e runbook si riusano così come sono; verdetto "adapts" ([PROJECT.md#L45](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PROJECT.md#L45), [#L50](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PROJECT.md#L50)).
- **Pacchetti puri** — i pacchetti di logica non toccano database né modelli; `services` è l'unica porta del dominio ([PRD.md#L137](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L137)).
- **Database** — Neon in UE (Francoforte) con branch dev separato, Drizzle, RLS con `withUser`, migrazioni solo additive, test su PGlite ([PRD.md#L138](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L138)).
- **Accesso** — Better Auth senza password, plugin admin, registrazione solo su invito (`SIGNUP_MODE=invite`, `ADMIN_EMAILS`), ruolo nuovo `author` ([PRD.md#L139](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L139), [#L148](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L148)).
- **Abbonamenti** — `billing` resta nel codice con `PAYMENTS_PROVIDER=none` e la UI di abbonamento dietro un flag spento ([PRD.md#L150](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L150)).
- **Lingue** — next-intl con inglese (default) e italiano dal primo giorno; codice, nomi e commenti in inglese ([PRD.md#L142](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L142), [#L3](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L3)).
- **CI** — coverage con le stesse soglie di Fluently ([PRD.md#L144](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L144)); repository privato `lukedj78/pylab` ([#L152](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L152)).
- **Stato** — fatto dallo skill `monorepo-bootstrap` con la PR #3, già in main ([tasks.md#L9](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L9)).

## Criteri di accettazione

- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test:coverage` e lo smoke e2e verdi in CI.
- [ ] Accesso solo su invito funzionante con il codice via email.
- [ ] Confini tra pacchetti verificati da `boundaries.json` in CI.

## File probabilmente coinvolti

- `apps/web/`
- `packages/{contracts,config,db,auth,agent-kit,billing,services}/`
- `boundaries.json`

## Dipendenze

- Prima: nessuna.
- Dopo: **Generate the PyLab theme from DESIGN.md and wire it into apps/web** (#8), **Build the code-editor kit components** (#10), **Bootstrap the eve agent with the authority table** (#11), **Build the beta landing, sign-in and code pages** (#12), **Build the invite flow and the admin users and invites pages** (#14), **Store code submissions with derived verdicts** (#23), **Build the lesson flow** (#22). In pratica ogni altra issue lavora su questo monorepo.

## Schermate coinvolte

Nessuna: è un task di infrastruttura. Le schermate di accesso (A1–A3) sono in #12.

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti e CI verde su main dopo il merge della PR #3.
- [ ] Skill da usare: `monorepo-bootstrap` (già usato per la PR #3).
- [ ] `spec-review` sul diff.

Stima: 8 punti (circa una settimana) · Fonti: tasks.md, PRD.md, PROJECT.md
