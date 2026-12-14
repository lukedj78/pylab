Sprint 4 — Beta completa · priority: P2 · Epic Content and admin · US-17. Tiene la beta dentro il budget: è l'unico posto dove l'admin vede quanto costano tutor e spiegazioni.

**Cosa fare:** costruire I4 su `/app/admin/spend`: mese, oggi, costo per utente attivo, grafico di 7 giorni e tabella per funzione; avviso all'80% del budget mensile; stato vuoto.
Riferimento: [tasks.md#L225](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L225)

## Cosa è stato deciso

- **Fonte dei numeri** — una riga `[ai-spend]` per chiamata e la pagina `/app/admin/spend` ([PRD.md#L118](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L118)); i numeri coincidono con il ledger ([tasks.md#L226](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L226)).
- **Budget** — tetti giornalieri per persona e budget mensile con avviso all'80% ([PRD.md#L117](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L117)).
- **Funzioni** — `hint`, `traceback_explain`, `exercise_draft`, `code_review`, ognuna con il suo modello e sforzo ([PRD.md#L116](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L116)).
- **Obiettivo** — costo AI per utente attivo sotto una soglia fissata ([PROJECT.md#L38](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PROJECT.md#L38)).
- **Colore dell'avviso** — Hint Amber per una quota vicina al limite ([DESIGN.md#L185](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L185)).
- **Ruoli** — pagina solo per admin ([screen-inventory.md#L69](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L69)).
- **Stati** — skeleton delle tabelle admin (I1, condiviso) dopo 300 ms e stato vuoto di I4 ([screen-inventory.md#L5](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L5)).
- **Componenti** — solo primitive del registry `@ui-agent` ([PRD.md#L141](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L141)).

## Criteri di accettazione

- [ ] I4 e I4-empty come le tavole, desktop e telefono.
- [ ] Mese, oggi, per utente attivo, grafico di 7 giorni e tabella per funzione.
- [ ] Avviso quando la spesa raggiunge l'80% del budget mensile.
- [ ] I numeri coincidono con il ledger `[ai-spend]`.
- [ ] Testi in inglese e italiano con next-intl.

## File probabilmente coinvolti

- `apps/web/app/[locale]/app/admin/spend/`
- `packages/services/`

## Dipendenze

- Prima: **Scaffold the monorepo from the Fluently template** (#5, `agent-kit` con `AI_CALLS` e tetti), **Build the invite flow and the admin users and invites pages** (#14), **Explain tracebacks in plain words** (#24), **Build the tutor drawer with graded hints** (#25).
- Dopo: nessuna task dipende da questa.

## Schermate coinvolte

Area I del canvas: I4 (spesa AI), I4-empty, I1-loading (skeleton condiviso dalle tabelle admin). [Canvas](https://claude.ai/artifact/AG7gU8PiBnAdwAEhJcR4iT), PNG in [docs/wireframes/png](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/png).

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti e test verdi (unit sui totali dal ledger, e2e di I4).
- [ ] `spec-review` sul diff.
- [ ] Tavole del canvas approvate prima del codice (approvate il 14 dicembre 2026).
- [ ] i18n en/it completa, solo primitive del registry, nessun colore scritto a mano.

Stima: 3 punti (circa un giorno) · Fonti: PRD.md, PROJECT.md, DESIGN.md, screen-inventory.md, tasks.md
