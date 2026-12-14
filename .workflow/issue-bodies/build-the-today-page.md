Sprint 2 — Accesso e lezione · priority: P1 · Epic Daily practice · US-7. È la prima pagina dopo l'accesso: dice cosa fare oggi e porta dritto alla lezione.

**Cosa fare:** costruire la pagina Oggi (C1, `/app`) con la card "Continua la lezione", la barra dei moduli del livello, la mappa del modulo corrente e la settimana. Servono lo stato vuoto del primo accesso e lo scheletro di caricamento.
Riferimento: [tasks.md#L111](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L111)

## Cosa è stato deciso

- **Contenuto** — "Continua la lezione" in grande, la barra dei moduli del livello e la mappa del modulo corrente con le lezioni fatte, quella di oggi e le prossime ([PRD.md#L15](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L15)).
- **Layout** — la mappa del modulo sta in una colonna laterale di 340px ([DESIGN.md#L323](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L323)).
- **Un'azione** — un solo pulsante primario per vista, in Run Cyan ([DESIGN.md#L327](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L327), [tasks.md#L112](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L112)).
- **Settimana** — solo obiettivo settimanale e settimane di fila ([PRD.md#L19](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L19)).
- **Sessione** — la lezione di oggi la sceglie `progress-policy` ([PRD.md#L34](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L34)).
- **Rotta e stati** — `/app`, storie US-7, US-11, US-13, stati caricamento e vuoto ([screen-inventory.md#L32](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L32)); scheletro solo dopo 300 ms senza dati ([screen-inventory.md#L5](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L5)).
- **Componenti** — solo primitive del registry `@ui-agent` ([PRD.md#L141](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L141)).
- **Esame** — la card dell'esame su C1 si apre solo quando tutti i moduli della banda sono finiti; è un'altra issue ([tasks.md#L171](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L171)).

## Criteri di accettazione

- [ ] C1 con "Continua la lezione", barra dei moduli, mappa del modulo corrente e settimana.
- [ ] Stato vuoto al primo accesso (C1-empty) e scheletro (C1-loading).
- [ ] Come le tavole C1, C1-empty e C1-loading, desktop e telefono.
- [ ] Un solo pulsante primario.
- [ ] Testi in inglese e italiano con next-intl.

## File probabilmente coinvolti

- `apps/web/app/[locale]/app/page.tsx`

## Dipendenze

- Prima: **Scaffold the monorepo from the Fluently template** (#5), **Generate the PyLab theme from DESIGN.md and wire it into apps/web** (#8), **Port progress-policy and the path model** (#19).
- Dopo: **Compute exam readiness on the path** (#28), che aggiunge la card dell'esame su C1.

## Schermate coinvolte

Area C del canvas: C1, C1-empty, C1-loading. [Canvas](https://claude.ai/artifact/AG7gU8PiBnAdwAEhJcR4iT), PNG in [docs/wireframes/png](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/png).

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti e test verdi (unit, e2e da Oggi alla lezione).
- [ ] `spec-review` sul diff.
- [ ] Tavole del canvas approvate prima del codice (approvate il 14 dicembre 2026).
- [ ] i18n en/it completa, solo primitive del registry, nessun colore scritto a mano.

Stima: 3 punti (circa un giorno) · Fonti: PRD.md, DESIGN.md, screen-inventory.md, tasks.md
