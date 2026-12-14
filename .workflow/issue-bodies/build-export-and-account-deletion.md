Sprint 4 — Beta completa · priority: P2 · Epic Account · US-18. Dà alla persona il controllo dei suoi dati: può portarli via e cancellare tutto.

**Cosa fare:** aggiungere la sezione dati in F1 e il dialogo F2 con conferma digitata (ELIMINA). L'export è un JSON con progressi, consegne e stime; la cancellazione rimuove profilo, progressi, codice e passkey.
Riferimento: [tasks.md#L235](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L235)

## Cosa è stato deciso

- **Conferma** — digitata, con la parola ELIMINA ([tasks.md#L235](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L235)).
- **Cosa si cancella** — profilo, progressi, codice e passkey, con test su PGlite ([tasks.md#L236](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L236)).
- **Cosa si esporta** — JSON con progressi, consegne e stime ([tasks.md#L235](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L235)); include lo storico delle stime dei test ripetuti ([tasks.md#L97](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L97)).
- **Dati** — RLS con `withUser`, test su PGlite, tabella `code_submissions` ([PRD.md#L138](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L138)); nessun dato di un utente leggibile da un altro ([PROJECT.md#L39](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PROJECT.md#L39)).
- **Accesso al dominio** — solo attraverso `services` ([PRD.md#L137](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L137)).
- **Colore** — Fail Red per le azioni distruttive ([DESIGN.md#L183](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L183)).
- **Stati** — F2 con caricamento e successo ([screen-inventory.md#L60](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L60)).
- **Componenti** — solo primitive del registry `@ui-agent` ([PRD.md#L141](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L141)).

## Criteri di accettazione

- [ ] F2 come la tavola, con caricamento e successo.
- [ ] La cancellazione parte solo dopo aver digitato ELIMINA.
- [ ] La cancellazione rimuove profilo, progressi, codice e passkey; verificato su PGlite.
- [ ] Export in JSON con progressi, consegne e stime.
- [ ] Testi in inglese e italiano con next-intl.

## File probabilmente coinvolti

- `apps/web/app/[locale]/app/account/`
- `packages/services/`

## Dipendenze

- Prima: **Add passkey enrolment and management** (#13), **Store code submissions with derived verdicts** (#23), **Build the account page with beta access** (#38).
- Dopo: **Allow retaking the placement test** (#18) (lo storico delle stime è visibile nell'export).

## Schermate coinvolte

Area F del canvas: F1 (sezione dati), F2 (export e cancellazione). [Canvas](https://claude.ai/artifact/AG7gU8PiBnAdwAEhJcR4iT), PNG in [docs/wireframes/png](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/png).

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti e test verdi (integrazione su PGlite, e2e di F2).
- [ ] `spec-review` sul diff.
- [ ] Tavole del canvas approvate prima del codice (approvate il 14 dicembre 2026).
- [ ] i18n en/it completa, solo primitive del registry, nessun colore scritto a mano.

Stima: 3 punti (circa un giorno) · Fonti: PRD.md, PROJECT.md, DESIGN.md, screen-inventory.md, tasks.md
