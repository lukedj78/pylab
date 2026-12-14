Sprint 3 — Test d'ingresso, esame e beta online · priority: P1 · Epic Placement test · US-4. È il primo passo di ogni nuovo utente: senza il test non c'è livello, non c'è percorso e non parte la pratica quotidiana.

**Cosa fare:** costruire il test d'ingresso: introduzione (B1), item chiuso (B2), item di codice corretto sulla sandbox server con test nascosti (B3), con pausa e ripresa.
Riferimento: [tasks.md#L80](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L80)

## Cosa è stato deciso

- **Storia** — un test che si adatta alle risposte ([PRD.md#L49](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L49)); circa 20 minuti, 6–10 item per abilità ([#L33](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L33)).
- **Introduzione** — B1 dice 20 minuti, quattro abilità, ed è una stima ([screen-inventory.md#L21](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L21)).
- **Item chiusi** — quiz di concetti o "cosa stampa questo codice", corretti in modo chiuso ([screen-inventory.md#L22](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L22), [PRD.md#L78](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L78)).
- **Item di codice** — B3 scrive o corregge codice contro test nascosti ([screen-inventory.md#L23](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L23)); corretti sulla sandbox server ([tasks.md#L80](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L80)).
- **Sandbox** — server a rete chiusa per il test d'ingresso; i test nascosti non vanno mai nel browser ([PRD.md#L35](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L35)).
- **Agenti** — nessun agente può rispondere a un item del test ([PRD.md#L107](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L107)).
- **Item fissi** — nessuna generazione di item a runtime ([PRD.md#L129](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L129)).
- **Tetti** — esecuzioni in sandbox server limitate per persona al giorno ([PRD.md#L117](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L117)).
- **Stati** — B2 con caricamento, B3 con caricamento ed errore ([screen-inventory.md#L22](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L22), [#L23](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L23)).

## Criteri di accettazione

- [ ] Gli item di codice non mandano mai i test nascosti al browser.
- [ ] Risposte salvate per item; pausa e ripresa.
- [ ] Tavole B1–B3, desktop e telefono.
- [ ] Testi in inglese e italiano.

## File probabilmente coinvolti

- `apps/web/app/[locale]/app/placement/`
- `packages/services/`

## Dipendenze

- Prima: **Scaffold the monorepo from the Fluently template** (#5), **Add the sandbox package with Pyodide and Vercel Sandbox runners** (#6), **Write the P1 curriculum and the first item lot** (#7), **Generate the PyLab theme from DESIGN.md and wire it into apps/web** (#8), **Build the code-editor kit components** (#10), **Port the IRT engine into an assessment package** (#15).
- Dopo: **Build the placement result and path assignment** (#17), **Allow retaking the placement test** (#18).

## Schermate coinvolte

Area B del canvas: B1 introduzione, B2 item chiuso, B3 item di codice. [Canvas](https://claude.ai/artifact/AG7gU8PiBnAdwAEhJcR4iT), PNG in [docs/wireframes/png](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/png).

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti e test verdi (unit, e2e del test con pausa e ripresa).
- [ ] `spec-review` sul diff.
- [ ] Tavole del canvas approvate prima del codice (approvate il 14 dicembre 2026).
- [ ] i18n en/it completa, solo primitive del registry, nessun colore scritto a mano.

Stima: 5 punti (2–3 giorni) · Fonti: tasks.md, PRD.md, screen-inventory.md
