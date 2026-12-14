Sprint 4 — Beta completa · priority: P3 · Epic Placement test · US-6. Rende il test d'ingresso ripetibile, così chi studia misura i progressi; non blocca altre issue.

**Cosa fare:** permettere di rifare il test d'ingresso da B4 e da D1, tenendo lo storico delle stime. Per i principianti c'è la scorciatoia "Parto da P1", che salta il test.
Riferimento: [tasks.md#L96](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L96)

## Cosa è stato deciso

- **Ripetibile** — il test d'ingresso è gratuito e ripetibile ([PRD.md#L33](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L33), [PRD.md#L51](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L51)).
- **Da dove si riparte** — dal risultato B4 e dalla pagina Percorso D1 ([tasks.md#L96](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L96)); B1 e B4 coprono già US-6 ([screen-inventory.md#L21](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L21), [#L24](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L24)).
- **Storico** — le stime precedenti restano e si vedono nell'export dell'account ([tasks.md#L96](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L96), [tasks.md#L97](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L97)); l'export contiene le stime ([tasks.md#L235](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L235)).
- **Livello d'esame** — un nuovo test non abbassa mai un livello ottenuto con l'esame ([tasks.md#L97](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L97)).
- **Stima** — il risultato del test resta una stima, non una certificazione ([PRD.md#L130](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L130)).
- **"Parto da P1"** — chi è principiante può saltare il test e partire da P1 ([tasks.md#L96](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L96)).
- **Livelli che valgono** — il livello vero si ottiene con l'esame a regole fisse ([PROJECT.md#L31](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PROJECT.md#L31)).

## Criteri di accettazione

- [ ] Si può rifare il test da B4 e da D1.
- [ ] Lo storico delle stime è conservato e visibile nell'export dell'account.
- [ ] Un nuovo test non abbassa mai un livello ottenuto con l'esame.
- [ ] "Parto da P1" porta un principiante su P1 senza fare il test.

## File probabilmente coinvolti

- `packages/services/`
- `apps/web/app/[locale]/app/placement/`

## Dipendenze

- Prima: **Build the placement run with closed and code items** (#16), **Build the placement result and path assignment** (#17), **Build the Path page and change-path dialog** (#21), **Build the exam run and results** (#30).
- Dopo: **Build export and account deletion** (#37), che mostra lo storico delle stime nell'export.

## Schermate coinvolte

Area B e area D del canvas: B1 (intro del test), B4 (risultato), D1 (percorso). [Canvas](https://claude.ai/artifact/AG7gU8PiBnAdwAEhJcR4iT), PNG in [docs/wireframes/png](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/png).

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti e test verdi (unit su `services`, e2e del nuovo test).
- [ ] `spec-review` sul diff.
- [ ] Tavole del canvas approvate prima del codice (approvate il 14 dicembre 2026).
- [ ] i18n en/it completa, solo primitive del registry, nessun colore scritto a mano.

Stima: 2 punti (circa mezza giornata) · Fonti: PRD.md, PROJECT.md, screen-inventory.md, tasks.md
