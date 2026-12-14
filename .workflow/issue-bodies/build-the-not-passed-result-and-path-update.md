Sprint 4 — Beta completa · priority: P2 · Epic Exams · US-15. Chi non passa deve sapere cosa gli manca: senza E4 un esame fallito è un vicolo cieco e il percorso non si aggiorna sugli obiettivi mancati.

**Cosa fare:** costruire E4 su `/app/exam/result`: parti superate e tenute, cosa allenare, 5 sessioni aggiunte sugli obiettivi mancati e data del nuovo tentativo. Il percorso si aggiorna con `progress-policy`.
Riferimento: [tasks.md#L192](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L192)

## Cosa è stato deciso

- **Promozione parziale** — servono tutte le abilità; una promozione parziale vale 30 giorni, il nuovo tentativo si apre dopo 7 giorni e 5 sessioni sugli obiettivi mancati e ripete solo le abilità non superate ([PRD.md#L92](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L92)).
- **Regole in codice** — soglie, validità di 30 giorni e attesa per il nuovo tentativo sono funzioni pure di **Implement the exam rules as pure functions** (#29) ([tasks.md#L179](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L179)).
- **Aggiornamento del percorso** — pianificare le sessioni è un'azione "da solo" con regole in codice, nessun modello ([PRD.md#L103](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L103), [tasks.md#L107](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L107)).
- **Contenuto di E4** — cosa manca, data del nuovo tentativo, percorso aggiornato; nessuno stato extra disegnato ([screen-inventory.md#L53](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L53)).
- **Test nascosti** — mai mostrati fuori dal loro momento, nemmeno nel riepilogo ([DESIGN.md#L340](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L340)).
- **Colori** — verde e rosso solo per esiti e stati ([DESIGN.md#L338](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L338)).
- **Componenti** — solo primitive del registry `@ui-agent` ([PRD.md#L141](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L141)).

## Criteri di accettazione

- [ ] E4 come la tavola: parti superate e tenute, cosa allenare, data del nuovo tentativo.
- [ ] Dopo un esame non superato il percorso riceve 5 sessioni sugli obiettivi mancati.
- [ ] Il nuovo tentativo ripete solo le abilità non superate.
- [ ] Testi in inglese e italiano con next-intl.

## File probabilmente coinvolti

- `apps/web/app/[locale]/app/exam/result/`
- `packages/progress-policy/`

## Dipendenze

- Prima: **Port progress-policy and the path model** (#19), **Implement the exam rules as pure functions** (#29), **Build the exam run and results** (#30).
- Dopo: **Compute exam readiness on the path** (#28) (la card mostra la data del nuovo tentativo).

## Schermate coinvolte

Area E del canvas: E4 (esame non superato). [Canvas](https://claude.ai/artifact/AG7gU8PiBnAdwAEhJcR4iT), PNG in [docs/wireframes/png](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/png).

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti e test verdi (unit sulle regole del nuovo tentativo, e2e di E4).
- [ ] `spec-review` sul diff.
- [ ] Tavole del canvas approvate prima del codice (approvate il 14 dicembre 2026).
- [ ] i18n en/it completa, solo primitive del registry, nessun colore scritto a mano.

Stima: 3 punti (circa un giorno) · Fonti: PRD.md, DESIGN.md, screen-inventory.md, tasks.md
