Sprint 4 — Beta completa · priority: P2 · Epic Edges and release. Copre i bordi dell'app: una pagina sbagliata, un errore del server o una manutenzione non lasciano mai la persona su una pagina bianca.

**Cosa fare:** costruire X1 (404), X2 (500 con codice di errore) e X3 (manutenzione), con skeleton che compaiono dopo 300 ms e un error boundary per ogni gruppo di route.
Riferimento: [tasks.md#L251](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L251)

## Cosa è stato deciso

- **Pagina non trovata** — X1 su `/[...]` ([screen-inventory.md#L75](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L75)).
- **Errore del server** — X2: il lavoro resta salvato e si può riprovare ([screen-inventory.md#L76](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L76)); la pagina mostra il codice di errore ([tasks.md#L251](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L251)).
- **Manutenzione** — X3 su `/maintenance` ([screen-inventory.md#L77](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L77)).
- **Skeleton** — rispecchiano il layout della pagina e compaiono solo dopo 300 ms senza dati ([screen-inventory.md#L5](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L5)).
- **Report degli errori** — inviato senza dati personali ([tasks.md#L252](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L252)).
- **Un'azione principale** — un solo pulsante pieno per vista ([DESIGN.md#L264](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L264)).
- **Lingua** — inglese e italiano con next-intl ([PRD.md#L142](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L142)).
- **Componenti** — solo primitive del registry `@ui-agent` ([PRD.md#L141](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L141)).

## Criteri di accettazione

- [ ] X1, X2 e X3 come le tavole, desktop e telefono.
- [ ] X2 mostra il codice di errore e permette di riprovare.
- [ ] Error boundary per ogni gruppo di route; skeleton dopo 300 ms.
- [ ] Il report degli errori non contiene dati personali.
- [ ] Testi in inglese e italiano con next-intl.

## File probabilmente coinvolti

- `apps/web/app/[locale]/not-found.tsx`
- `apps/web/app/[locale]/error.tsx`
- `apps/web/app/maintenance/`

## Dipendenze

- Prima: **Scaffold the monorepo from the Fluently template** (#5), **Generate the PyLab theme from DESIGN.md and wire it into apps/web** (#8).
- Dopo: nessuna task dipende da questa.

## Schermate coinvolte

Area X del canvas: X1 (non trovata), X2 (errore del server), X3 (manutenzione). [Canvas](https://claude.ai/artifact/AG7gU8PiBnAdwAEhJcR4iT), PNG in [docs/wireframes/png](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/png).

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti e test verdi (e2e di 404 ed errore).
- [ ] `spec-review` sul diff.
- [ ] Tavole del canvas approvate prima del codice (approvate il 14 dicembre 2026).
- [ ] i18n en/it completa, solo primitive del registry, nessun colore scritto a mano.

Stima: 2 punti (circa mezza giornata) · Fonti: PRD.md, DESIGN.md, screen-inventory.md, tasks.md
