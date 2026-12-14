Sprint 2 — Accesso e lezione · priority: P1 · Epic Daily practice · US-8. Salva ogni consegna di codice con il suo esito: la lezione, il riepilogo di fine sessione e l'export la leggono da qui.

**Cosa fare:** aggiungere la tabella `code_submissions`, scritta solo tramite `services`, con il verdetto derivato dai risultati dei test, e un job di conservazione che cancella il codice vecchio tenendo l'esito.
Riferimento: [tasks.md#L129](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L129)

## Cosa è stato deciso

- **Tabella** — `code_submissions` è una delle tabelle nuove ([PRD.md#L138](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L138)).
- **Database** — Neon UE, Drizzle, RLS con `withUser`, migrazioni solo additive, test su PGlite ([PRD.md#L138](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L138)). Lo scaffold con `db` è già in main (PR #3).
- **Porta** — `services` è l'unica porta del dominio ([PRD.md#L137](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L137)).
- **Verdetto** — giusto solo se tutti i test sono verdi ([PRD.md#L81](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L81)); la correttezza la decidono i test, mai un modello ([PRD.md#L115](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L115)).
- **Isolamento** — nessun dato di un utente è leggibile da un altro, verificato dai test ([PROJECT.md#L39](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PROJECT.md#L39)).
- **Conservazione** — il codice vecchio si cancella, l'esito resta ([tasks.md#L130](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L130)).
- **Export e cancellazione** — l'export contiene le consegne; la cancellazione dell'account rimuove il codice ([tasks.md#L235](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L235), [tasks.md#L236](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L236)).
- *Proposta* — la durata di conservazione del codice non è scritta nelle fonti: va fissata nella PR.

## Criteri di accettazione

- [ ] Le consegne si scrivono in `code_submissions` solo tramite `services`.
- [ ] Il verdetto è derivato dai risultati dei test; il vincolo CHECK sul verdetto regge.
- [ ] RLS forzata sulla tabella.
- [ ] Il job di conservazione cancella il codice vecchio e tiene l'esito.

## File probabilmente coinvolti

- `packages/services/`
- `packages/db/`

## Dipendenze

- Prima: **Scaffold the monorepo from the Fluently template** (#5, PR #3 già in main), **Add the sandbox package with Pyodide and Vercel Sandbox runners** (#6, PR #1).
- Dopo: **Build the lesson flow** (#22), **Build the lesson-completed screen** (#27), **Build export and account deletion** (#37).

## Schermate coinvolte

Nessuna: è persistenza lato server.

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti e test verdi (unit su PGlite, inclusa la RLS).
- [ ] `spec-review` sul diff.
- [ ] Migrazione solo additiva.

Stima: 2 punti (circa mezza giornata) · Fonti: PRD.md, PROJECT.md, tasks.md
