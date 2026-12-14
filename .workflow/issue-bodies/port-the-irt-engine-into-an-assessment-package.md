Sprint 3 — Test d'ingresso, esame e beta online · priority: P1 · Epic Placement test · US-4. È il motore del test d'ingresso adattivo: senza, il test non sceglie gli item né stima il livello, e il percorso non si può assegnare.

**Cosa fare:** portare da Fluently il motore IRT in un pacchetto puro `packages/assessment`: scelta dell'item, aggiornamento dell'abilità per ciascuna delle quattro abilità, regola di stop (6–10 item per abilità).
Riferimento: [tasks.md#L75](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L75)

## Cosa è stato deciso

- **Storia** — un test che si adatta alle risposte, senza domande troppo facili o impossibili ([PRD.md#L49](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L49)).
- **Test adattivo** — motore IRT di Fluently, 6–10 item per abilità, circa 20 minuti, gratuito e ripetibile ([PRD.md#L33](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L33)).
- **Quattro abilità** — leggere codice, scrivere codice, debug, concetti ([PRD.md#L32](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L32)).
- **Scala** — cinque bande sulla scala interna 10–90; confini e soglie sono proposte da tarare con i primi dati ([PRD.md#L25](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L25), [#L151](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L151), [#L157](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L157)).
- **Pacchetto puro** — niente database né modelli; `services` è l'unica porta del dominio; confini da `boundaries.json` ([PRD.md#L137](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L137), [#L136](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L136)).
- **Si adatta da Fluently** — motore adattivo e item bank cambiano livelli e tipi di item ([PROJECT.md#L46](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PROJECT.md#L46)).
- **Stima** — il livello è una stima, non una certificazione ([PRD.md#L130](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L130)).
- **Niente item generati** — nessuna generazione di item a runtime per test ed esami ([PRD.md#L129](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L129)).

## Criteri di accettazione

- [ ] Scelta dell'item, aggiornamento dell'abilità per abilità e regola di stop (6–10 item per abilità).
- [ ] Test deterministici su studenti simulati.
- [ ] Nessun database e nessuna chiamata a modelli; confini rispettati.

## File probabilmente coinvolti

- `packages/assessment/`

## Dipendenze

- Prima: **Scaffold the monorepo from the Fluently template** (#5), **Write the P1 curriculum and the first item lot** (#7).
- Dopo: **Build the placement run with closed and code items** (#16), **Build the placement result and path assignment** (#17).

## Schermate coinvolte

Nessuna: è un pacchetto di logica senza interfaccia. Le schermate del test (B1–B4) sono in #16 e #17.

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti e test verdi.
- [ ] `boundaries.json` verde in CI.
- [ ] `spec-review` sul diff.

Stima: 5 punti (circa due giorni) · Fonti: tasks.md, PRD.md, PROJECT.md
