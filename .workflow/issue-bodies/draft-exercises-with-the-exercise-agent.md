Backlog · priority: P3 · Epic Content and admin · US-16. Accelera la scrittura dei lotti successivi di item; non blocca nessuna task della beta.

**Cosa fare:** aggiungere il tool `exercise_draft` (Haiku, sforzo medio) che propone item per un lotto. Una bozza resta solo se la soluzione di riferimento passa i suoi test nella sandbox; il risultato è una PR, mai una scrittura nel database.
Riferimento: [tasks.md#L212](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L212)

## Cosa è stato deciso

- **Autorità** — generare una bozza di esercizio, verificata dai test prima dell'uso, è un'azione "da solo" ([PRD.md#L102](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L102)).
- **Verifica** — le bozze sono sempre verificate eseguendo la soluzione di riferimento ([PRD.md#L36](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L36)); una bozza che fallisce i suoi test si scarta da sola ([tasks.md#L213](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L213)).
- **Modello** — `exercise_draft` su Haiku con sforzo medio in `AI_CALLS` ([PRD.md#L116](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L116)).
- **Uscita** — una PR, non una scrittura nel database ([tasks.md#L213](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L213)); gli item si scrivono nel repository, mai nell'app ([tasks.md#L208](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L208)).
- **Niente runtime** — nessuna generazione di item a runtime per test d'ingresso ed esami ([PRD.md#L129](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L129)).
- **Agente** — eve dentro `apps/web/agent`, `defaultTools: false`, un file per tool ([PRD.md#L140](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L140)).
- **Costi** — una riga `[ai-spend]` per chiamata ([PRD.md#L118](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L118)), dentro i tetti giornalieri e il budget mensile ([PRD.md#L117](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L117)).
- **Riservatezza** — messaggi, commit e PR riportano solo numeri, mai il testo degli item ([PRD.md#L84](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L84)).

## Criteri di accettazione

- [ ] `exercise_draft` propone item per un lotto e tiene solo quelli la cui soluzione di riferimento passa i test nella sandbox.
- [ ] Una bozza che fallisce i suoi test è scartata automaticamente.
- [ ] L'uscita è una PR, non una scrittura nel database.

## File probabilmente coinvolti

- `apps/web/agent/tools/exercise-draft.ts`
- `packages/curriculum/`

## Dipendenze

- Prima: **Add the sandbox package with Pyodide and Vercel Sandbox runners** (#6), **Write the P1 curriculum and the first item lot** (#7), **Bootstrap the eve agent with the authority table** (#11), **Run every item's reference solution in CI** (#32).
- Dopo: nessuna task dipende da questa.

## Schermate coinvolte

Nessuna: è un tool dell'agente senza interfaccia.

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti e test verdi.
- [ ] Eval verde: le bozze proposte passano l'eval delle soluzioni di riferimento in CI, quelle che falliscono sono scartate.
- [ ] Il tool prende l'identità dalla sessione, mai dagli argomenti del modello.
- [ ] Una riga `[ai-spend]` per chiamata.
- [ ] `spec-review` sul diff.

Stima: 3 punti (circa un giorno) · Fonti: PRD.md, tasks.md
