Sprint 2 — Accesso e lezione · priority: P1 · Epic Daily practice · US-9. Trasforma l'errore di Python in una frase che si capisce: è il modo in cui chi inizia impara dall'errore invece di bloccarsi.

**Cosa fare:** costruire il pannello C3 nella lezione: una frase da `traceback_explain` (Haiku, sforzo basso), il traceback originale chiuso e la riga dell'errore evidenziata. Per gli 11 errori più comuni la frase viene da una mappa statica, senza modello.
Riferimento: [tasks.md#L137](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L137)

## Cosa è stato deciso

- **Una frase** — feedback in italiano semplice; il messaggio originale di Python è chiuso, a un clic ([PRD.md#L18](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L18)).
- **Autorità** — spiegare un concetto o un traceback in pratica è un'azione "da solo" ([PRD.md#L100](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L100)).
- **Modello** — `traceback_explain` su Haiku con sforzo basso ([PRD.md#L116](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L116)).
- **Senza modello** — gli 11 errori comuni hanno una mappa statica e funzionano senza chiamate ([tasks.md#L138](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L138)).
- **Costi** — tetti giornalieri per persona e una riga `[ai-spend]` per chiamata ([PRD.md#L117](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L117), [PRD.md#L118](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L118)).
- **Agente** — eve in `apps/web/agent`, `defaultTools: false`, un file per tool ([PRD.md#L140](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L140)).
- **Visualizzatore** — intestazione su Fail Wash con il tipo di eccezione, la riga dello studente evidenziata e cliccabile, il pulsante "Spiega questo errore"; la risposta compare in una Tutor Note ([DESIGN.md#L294](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L294)).
- **Editor** — segno nel margine in Fail Red sulla riga indicata dal traceback ([DESIGN.md#L269](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L269)).
- **Schermata** — C3 è un pannello, stato errore ([screen-inventory.md#L34](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L34)).

## Criteri di accettazione

- [ ] C3 mostra una frase di spiegazione, il traceback originale chiuso e la riga evidenziata.
- [ ] Gli 11 errori comuni sono spiegati senza modello (mappa statica).
- [ ] Il tetto giornaliero è rispettato.
- [ ] Una riga `[ai-spend]` per ogni chiamata al modello.
- [ ] Come la tavola C3; testi in inglese e italiano con next-intl.

## File probabilmente coinvolti

- `apps/web/agent/tools/`
- `packages/feedback/`
- `apps/web/app/[locale]/app/lesson/`

## Dipendenze

- Prima: **Build the code-editor kit components** (#10), **Bootstrap the eve agent with the authority table** (#11), **Build the lesson flow** (#22).
- Dopo: **Build the AI spend page** (#36), che legge le righe `[ai-spend]`.

## Schermate coinvolte

Area C del canvas: C3 (errore spiegato). [Canvas](https://claude.ai/artifact/AG7gU8PiBnAdwAEhJcR4iT), PNG in [docs/wireframes/png](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/png).

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti e test verdi (unit sulla mappa statica, e2e di un errore nella lezione).
- [ ] Eval del tool `traceback_explain` verde.
- [ ] L'identità viene dalla sessione, mai dall'input del tool.
- [ ] `spec-review` sul diff.
- [ ] Tavole del canvas approvate prima del codice (approvate il 14 dicembre 2026).
- [ ] i18n en/it completa, solo primitive del registry, nessun colore scritto a mano.

Stima: 3 punti (circa un giorno) · Fonti: PRD.md, DESIGN.md, screen-inventory.md, tasks.md
