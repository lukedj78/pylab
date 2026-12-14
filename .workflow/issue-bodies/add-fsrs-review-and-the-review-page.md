Sprint 4 — Beta completa · priority: P2 · Epic Daily practice · US-11. Fa tornare concetti e snippet al momento giusto, così quello che si impara non si perde.

**Cosa fare:** portare il pacchetto `review` (FSRS), creare le card dalle lezioni finite e costruire la pagina C6 `/app/review`, una card alla volta. Il ripasso di 2 minuti apre ogni sessione; servono gli stati vuoto e scheletro.
Riferimento: [tasks.md#L153](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L153)

## Cosa è stato deciso

- **FSRS** — il ripasso dilazionato è FSRS, dentro la sessione quotidiana ([PRD.md#L34](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L34)).
- **2 minuti** — ripasso di 2 minuti a inizio sessione ([PRD.md#L14](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L14)).
- **Mix** — la quota di ripasso la decide `progress-policy` ([tasks.md#L106](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L106)).
- **Card** — nascono dalle lezioni finite ([tasks.md#L153](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L153)); per gli snippet la tabella `learner_snippets` è "eventuale" ([PRD.md#L138](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L138)).
- **Pacchetto puro** — niente database né modelli nella logica ([PRD.md#L137](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L137)).
- **C6** — `/app/review`, una card alla volta, stati caricamento, vuoto e successo ([screen-inventory.md#L37](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L37)); C6-empty e C6-loading disegnate ([screen-inventory.md#L5](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L5)).
- **Niente festeggiamenti** — niente coriandoli, mascotte o suoni ([DESIGN.md#L339](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L339)).

## Criteri di accettazione

- [ ] Pacchetto `review` portato, con test sul calendario FSRS.
- [ ] Le card nascono dalle lezioni finite.
- [ ] C6 mostra una card alla volta; ripasso di 2 minuti a inizio sessione.
- [ ] Come le tavole C6, C6-empty e C6-loading.
- [ ] Testi in inglese e italiano con next-intl.

## File probabilmente coinvolti

- `packages/review/`
- `apps/web/app/[locale]/app/review/`

## Dipendenze

- Prima: **Port progress-policy and the path model** (#19), **Build the lesson flow** (#22), **Generate the PyLab theme from DESIGN.md and wire it into apps/web** (#8).
- Dopo: nessuna issue dipende da questa.

## Schermate coinvolte

Area C del canvas: C6, C6-empty, C6-loading. [Canvas](https://claude.ai/artifact/AG7gU8PiBnAdwAEhJcR4iT), PNG in [docs/wireframes/png](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/png).

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti e test verdi (unit sul pacchetto FSRS, e2e del ripasso).
- [ ] `spec-review` sul diff.
- [ ] Tavole del canvas approvate prima del codice (approvate il 14 dicembre 2026).
- [ ] i18n en/it completa, solo primitive del registry, nessun colore scritto a mano.

Stima: 5 punti (circa due giorni) · Fonti: PRD.md, DESIGN.md, screen-inventory.md, tasks.md
