Sprint 4 — Beta completa · priority: P2 · Epic Content and admin · US-16. Dà ad author ed editor un posto dove vedere gli item e provare la soluzione di riferimento contro i test, senza toccare il repository.

**Cosa fare:** costruire I3 su `/app/admin/items`: elenco degli item in sola lettura per gli `editor` e console per gli `author` che esegue la soluzione di riferimento nella sandbox server; stato senza risultati.
Riferimento: [tasks.md#L207](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L207)

## Cosa è stato deciso

- **Ruoli** — item bank in sola lettura per `editor`, console dei test per `author` ([PRD.md#L39](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L39)); `author` è un ruolo nuovo di Better Auth ([PRD.md#L139](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L139)); I3 è aperta ad admin, author ed editor ([screen-inventory.md#L68](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L68)).
- **Dove si scrivono gli item** — nel repository, mai nell'app ([tasks.md#L208](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L208)).
- **Esecuzione** — nella sandbox server a rete chiusa in fra1 ([PRD.md#L149](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L149)), la stessa porta della PR #1.
- **Riservatezza** — test nascosti, testo degli item e soluzioni non compaiono fuori dal loro momento ([DESIGN.md#L340](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L340)).
- **Risultati** — una riga per test, verde o rossa, con atteso e ricevuto per i fallimenti ([DESIGN.md#L279](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L279)).
- **Stati** — skeleton delle tabelle admin (I1, condiviso da I2–I4) dopo 300 ms; stato vuoto di I3 per una ricerca senza risultati ([screen-inventory.md#L5](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L5)).
- **Componenti** — solo primitive del registry `@ui-agent`; pannello test dal kit ([PRD.md#L141](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L141)).
- *Proposta* — chi non ha uno dei tre ruoli vede X5; l'inventario prevede X5 per i non admin ([screen-inventory.md#L79](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L79)), ma non dice nulla di author ed editor.

## Criteri di accettazione

- [ ] I3 e I3-empty come le tavole, desktop e telefono.
- [ ] Gli `editor` vedono l'elenco ma non possono eseguire; gli `author` eseguono la soluzione di riferimento nella sandbox server.
- [ ] Nessuna modifica agli item dall'app: si scrivono nel repository.
- [ ] Skeleton e stato senza risultati come da inventario.
- [ ] Testi in inglese e italiano con next-intl.

## File probabilmente coinvolti

- `apps/web/app/[locale]/app/admin/items/`
- `packages/services/`

## Dipendenze

- Prima: **Add the sandbox package with Pyodide and Vercel Sandbox runners** (#6), **Write the P1 curriculum and the first item lot** (#7), **Build the code-editor kit components** (#10), **Build the invite flow and the admin users and invites pages** (#14), **Run every item's reference solution in CI** (#32).
- Dopo: nessuna task dipende da questa.

## Schermate coinvolte

Area I del canvas: I3 (item bank e console), I3-empty, I1-loading (skeleton condiviso dalle tabelle admin). [Canvas](https://claude.ai/artifact/AG7gU8PiBnAdwAEhJcR4iT), PNG in [docs/wireframes/png](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/png).

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti e test verdi (unit sui permessi per ruolo, e2e di I3).
- [ ] `spec-review` sul diff.
- [ ] Tavole del canvas approvate prima del codice (approvate il 14 dicembre 2026).
- [ ] i18n en/it completa, solo primitive del registry, nessun colore scritto a mano.

Stima: 3 punti (circa un giorno) · Fonti: PRD.md, DESIGN.md, screen-inventory.md, tasks.md
