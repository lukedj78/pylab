Sprint 2 — Accesso e lezione · priority: P1 · Epic Content and admin · US-16. Garantisce che nessun item sbagliato arrivi a chi studia: il curriculum P2, la console dei test e le bozze dell'agente si appoggiano su questo controllo.

**Cosa fare:** aggiungere un eval in CI che a ogni PR esegue la soluzione di riferimento di ogni item di codice contro i suoi test, su entrambi i runner, con un report per modulo.
Riferimento: [tasks.md#L202](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L202)

## Cosa è stato deciso

- **Eval a ogni PR** — la soluzione di riferimento di ogni item gira contro i suoi test a ogni PR ([PRD.md#L143](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L143)); è un criterio di successo del progetto ([PROJECT.md#L37](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PROJECT.md#L37)).
- **Due runner** — ogni item passa su Pyodide e sulla sandbox server, dietro l'unica porta `SandboxRunner` ([tasks.md#L14](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L14)). La porta è nella PR #1.
- **Riservatezza** — chi fa il test non vede mai gli item: messaggi, commit e PR riportano solo numeri ([PRD.md#L84](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L84)); un item rotto fa fallire la CI con il suo id, mai con il testo ([tasks.md#L203](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L203)).
- **Identità degli item** — id permanente; un item riscritto prende un id nuovo ([PRD.md#L84](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L84)).
- **Chi decide** — la correttezza del codice la decidono i test, mai un modello ([PRD.md#L115](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L115)).
- **CI** — stesse soglie di Fluently ([PRD.md#L144](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L144)); i confini tra pacchetti restano imposti da `boundaries.json` ([PRD.md#L136](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L136)).
- **Primo lotto** — i 59 item P1 con soluzioni e test ([tasks.md#L19](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L19)), nella PR #2.
- **Limiti** — tempo e memoria della sandbox sono ancora una domanda aperta ([PRD.md#L156](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L156)); si usano quelli iniziali di 5 secondi e 128 MB ([PRD.md#L149](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L149)).

## Criteri di accettazione

- [ ] A ogni PR ogni item di codice passa i suoi test su entrambi i runner.
- [ ] Report per modulo nell'output della CI.
- [ ] Un item rotto fa fallire la CI mostrando il suo id, mai il testo.

## File probabilmente coinvolti

- `packages/curriculum/scripts/`
- `.github/workflows/ci.yml`

## Dipendenze

- Prima: **Scaffold the monorepo from the Fluently template** (#5, PR #3 già su main), **Add the sandbox package with Pyodide and Vercel Sandbox runners** (#6, PR #1), **Write the P1 curriculum and the first item lot** (#7, PR #2).
- Dopo: **Build the item bank and test console** (#33), **Draft exercises with the exercise agent** (#34), **Write the P2 curriculum and item lot** (#35).

## Schermate coinvolte

Nessuna: è una task di CI senza interfaccia.

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti; job verde su main con il lotto P1.
- [ ] Prova con un item rotto: la CI fallisce e mostra solo l'id.
- [ ] `spec-review` sul diff.

Stima: 2 punti (circa mezza giornata) · Fonti: PRD.md, PROJECT.md, tasks.md
