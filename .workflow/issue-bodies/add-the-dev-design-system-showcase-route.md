Sprint 1 — Fondamenta · priority: P1 · Epic Setup. È il banco di prova del tema e dei componenti: chi costruisce una schermata controlla qui come appare ogni primitiva in ogni stato, in chiaro e in scuro.

**Cosa fare:** aggiungere la route `/dev`, visibile solo in sviluppo, con una pagina che mostra ogni primitiva e ogni componente PyLab in tutti gli stati, come la tavola del design system sul canvas (campi, OTP, select, checkbox, radio, switch, dialog, toast, alert, tabs, tabella, skeleton, stato vuoto).
Riferimento: [tasks.md#L29](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L29)

## Cosa è stato deciso

- **Contenuto** — tutte le primitive e i componenti PyLab, in tutti gli stati, come la tavola DS ([tasks.md#L29](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L29)).
- **Solo sviluppo** — la pagina non esiste in produzione ([tasks.md#L30](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L30)).
- **Componenti PyLab** — Run Button, Code Editor, Run Bar, pannello test, barra "tutti i test passati", console, traceback, diff, Tutor Note, Level Badge, Objective Row, eyebrow ([DESIGN.md#L259](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L259)).
- **Primitive** — solo dal registry `@ui-agent`; niente superfici, badge o pulsanti disegnati a mano ([PRD.md#L141](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L141), [DESIGN.md#L341](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L341)).
- **Un'azione primaria** — Run Cyan su un solo controllo pieno per vista ([DESIGN.md#L327](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L327)).
- **Chiaro e scuro** — stessa cura per entrambi; ogni token ha un valore scuro ([DESIGN.md#L333](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L333)).
- **Skeleton** — rispecchiano il layout della pagina e compaiono solo dopo 300 ms senza dati ([screen-inventory.md#L5](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L5)).

## Criteri di accettazione

- [ ] Corrisponde alla tavola DS del canvas.
- [ ] Nascosta in produzione.
- [ ] axe non trova violazioni.

## File probabilmente coinvolti

- `apps/web/app/[locale]/dev/page.tsx`

## Dipendenze

- Prima: **Generate the PyLab theme from DESIGN.md and wire it into apps/web** (#8), **Build the code-editor kit components** (#10) per i componenti di codice.
- Dopo: nessuna issue la richiede; serve da riferimento a tutte le issue di interfaccia.

## Schermate coinvolte

Tavola del design system del canvas (00-design-system). [Canvas](https://claude.ai/artifact/AG7gU8PiBnAdwAEhJcR4iT), PNG in [docs/wireframes/png](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/png).

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti, axe senza violazioni.
- [ ] Skill da usare: `design-md-to-app`.
- [ ] Tavole del canvas approvate prima del codice (approvate il 14 dicembre 2026).
- [ ] i18n en/it completa, solo primitive del registry, nessun colore scritto a mano.

Stima: 3 punti (circa un giorno) · Fonti: tasks.md, DESIGN.md, PRD.md, screen-inventory.md
