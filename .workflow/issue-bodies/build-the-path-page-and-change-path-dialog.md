Sprint 4 — Beta completa · priority: P2 · Epic Daily practice · US-7. Rende visibile il percorso lineare e permette di tornare indietro o cambiare percorso senza perdere i progressi.

**Cosa fare:** costruire la pagina Percorso (D1, `/app/path`) con i moduli e il loro stato, il modulo corrente aperto e la card dell'esame, più il dialogo di conferma D2 per cambiare percorso. Prima del test d'ingresso la pagina mostra lo stato vuoto.
Riferimento: [tasks.md#L116](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L116)

## Cosa è stato deciso

- **Percorso visibile** — il percorso è lineare ma visibile; la pagina Percorso permette di tornare indietro ([PRD.md#L15](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L15)).
- **D1** — obiettivi con stato, concetti, prontezza; stati caricamento e vuoto ([screen-inventory.md#L43](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L43)).
- **Cambiare percorso** — azione "chiedi prima" nella tabella di autorità ([PRD.md#L105](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L105)); D2 è il dialogo di conferma ([screen-inventory.md#L44](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L44)).
- **Progressi** — cambiando percorso i progressi restano ([tasks.md#L117](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L117)).
- **Righe obiettivo** — anello di stato (vuoto, in corso in Run Cyan, fatto in Pass Green), testo in IBM Plex Sans 14px, tag del concetto in mono ([DESIGN.md#L314](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L314)).
- **Badge di livello** — `P2` mono maiuscolo su Cyan Mist ([DESIGN.md#L309](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L309)).
- **Card dell'esame** — si apre solo quando tutti i moduli della banda sono finiti; la regola è un'altra issue ([tasks.md#L171](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L171)).
- **Stati** — scheletro solo dopo 300 ms, stato vuoto disegnato per D1 ([screen-inventory.md#L5](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L5)).

## Criteri di accettazione

- [ ] D1 mostra i moduli con il loro stato, il modulo corrente aperto e la card dell'esame.
- [ ] Stato vuoto prima del test d'ingresso.
- [ ] Cambiare percorso chiede prima conferma (D2), come da tabella di autorità; i progressi restano.
- [ ] Come le tavole D1, D1-empty, D1-loading e D2.
- [ ] Testi in inglese e italiano con next-intl.

## File probabilmente coinvolti

- `apps/web/app/[locale]/app/path/`

## Dipendenze

- Prima: **Port progress-policy and the path model** (#19), **Build the placement result and path assignment** (#17), **Generate the PyLab theme from DESIGN.md and wire it into apps/web** (#8).
- Dopo: **Compute exam readiness on the path** (#28), **Allow retaking the placement test** (#18).

## Schermate coinvolte

Area D del canvas: D1, D1-empty, D1-loading, D2. [Canvas](https://claude.ai/artifact/AG7gU8PiBnAdwAEhJcR4iT), PNG in [docs/wireframes/png](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/png).

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti e test verdi (unit, e2e del cambio percorso).
- [ ] `spec-review` sul diff.
- [ ] Tavole del canvas approvate prima del codice (approvate il 14 dicembre 2026).
- [ ] i18n en/it completa, solo primitive del registry, nessun colore scritto a mano.

Stima: 3 punti (circa un giorno) · Fonti: PRD.md, DESIGN.md, screen-inventory.md, tasks.md
