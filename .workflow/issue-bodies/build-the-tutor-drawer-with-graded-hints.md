Sprint 2 — Accesso e lezione · priority: P1 · Epic Daily practice · US-10. È il tutor che guida senza risolvere: la promessa "un tutor che non bara" passa da qui.

**Cosa fare:** costruire il pannello laterale del tutor (C4): aiuti graduali da 1 a 3, domande libere, soluzione solo dopo il terzo aiuto e dopo una conferma che l'esercizio non conterà come risolto.
Riferimento: [tasks.md#L145](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L145)

## Cosa è stato deciso

- **Tutor a scomparsa** — il pulsante "Tutor" nell'intestazione apre un pannello laterale con al massimo 3 aiuti graduali e domande libere, e lo richiude ([PRD.md#L17](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L17)).
- **Pannello** — 380px, bottom sheet su telefono, si chiude con ×, mai aperto di default ([DESIGN.md#L323](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L323)).
- **Mai la soluzione intera** — suggerimenti graduati, il lavoro resta di chi studia ([PRD.md#L57](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L57), [PRD.md#L36](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L36)).
- **Autorità** — dare un aiuto in pratica: da solo; mostrare la soluzione: chiedi prima, con il testo "Vuoi vedere la soluzione? L'esercizio non conterà come risolto." ([PRD.md#L101](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L101), [PRD.md#L104](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L104)).
- **Modello e tetti** — `hint` su Haiku con sforzo basso; tetto giornaliero di messaggi al tutor per persona ([PRD.md#L116](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L116), [PRD.md#L117](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L117)).
- **Aspetto** — Tutor Note su Violet Soft, aiuti numerati (`HINT 1 OF 3`) ([DESIGN.md#L304](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L304)); Hint Amber segna l'aiuto che toglie il "risolto" ([DESIGN.md#L185](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L185)).
- **Soluzione** — il diff con la soluzione compare solo a esercizio chiuso o quando la soluzione è stata chiesta ([DESIGN.md#L297](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L297)).
- **Evento** — `hint_requested` ([PRD.md#L124](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L124)).
- **Schermata** — C4, aiuti 1–3, domande libere, soluzione dopo il terzo aiuto ([screen-inventory.md#L35](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L35)).

## Criteri di accettazione

- [ ] Aiuti 1–3 e domande libere nel pannello C4.
- [ ] La soluzione compare solo dopo il terzo aiuto e dopo la conferma che l'esercizio non conterà.
- [ ] Il tutor non mostra mai la soluzione se non viene chiesta.
- [ ] Evento `hint_requested` registrato.
- [ ] Pannello chiuso di default; focus intrappolato mentre è aperto.
- [ ] Come la tavola C4; testi in inglese e italiano con next-intl.

## File probabilmente coinvolti

- `apps/web/agent/tools/hint.ts`
- `apps/web/app/[locale]/app/lesson/`

## Dipendenze

- Prima: **Bootstrap the eve agent with the authority table** (#11), **Build the code-editor kit components** (#10), **Build the lesson flow** (#22).
- Dopo: **Build the AI spend page** (#36), che legge le righe `[ai-spend]` delle chiamate `hint`.

## Schermate coinvolte

Area C del canvas: C4 (pannello del tutor). [Canvas](https://claude.ai/artifact/AG7gU8PiBnAdwAEhJcR4iT), PNG in [docs/wireframes/png](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/png).

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti e test verdi (unit, e2e dei tre aiuti e della conferma).
- [ ] Eval del tool `hint` verde, incluso il caso "mai la soluzione non chiesta".
- [ ] L'identità viene dalla sessione, mai dall'input del tool.
- [ ] `spec-review` sul diff.
- [ ] Tavole del canvas approvate prima del codice (approvate il 14 dicembre 2026).
- [ ] i18n en/it completa, solo primitive del registry, nessun colore scritto a mano.

Stima: 5 punti (circa due giorni) · Fonti: PRD.md, DESIGN.md, screen-inventory.md, tasks.md
