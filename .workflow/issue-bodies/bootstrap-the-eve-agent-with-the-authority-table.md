Sprint 1 — Fondamenta · priority: P1 · Epic Setup. Il tutor, la spiegazione dei traceback e l'agente degli esercizi vivono qui; la tabella di autorità garantisce che nessun agente possa rispondere a un esame.

**Cosa fare:** creare l'agente eve in `apps/web/agent` con `defaultTools: false` e un file per tool, in modo che le azioni "mai" della tabella di autorità non si possano registrare.
Riferimento: [tasks.md#L39](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L39)

## Cosa è stato deciso

- **Posto e forma** — agente eve dentro `apps/web/agent`, `defaultTools: false`, un file per tool ([PRD.md#L140](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L140)).
- **Tabella di autorità** — "da solo": spiegare concetti e traceback, aiuti graduati, bozze di esercizi verificate, pianificare la sessione ([PRD.md#L100](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L100)).
- **Chiedi prima** — mostrare la soluzione completa ("Vuoi vedere la soluzione? L'esercizio non conterà come risolto."), cambiare percorso, toccare un abbonamento ([PRD.md#L104](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L104)).
- **Mai** — rispondere a un item del test d'ingresso o dell'esame, consegnare un esame, leggere i test nascosti ([PRD.md#L107](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L107)).
- **Contratto** — un tool per un'azione "mai" non si può registrare; il contratto sta in `contracts` ([PRD.md#L111](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L111)).
- **Agenti** — tutor, exercise, assessor (solo parti aperte), progress (regole in codice, nessun modello) ([PRD.md#L36](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L36)).
- **Modelli e costi** — `AI_CALLS` con sforzo esplicito per funzione; tetti giornalieri per persona; una riga `[ai-spend]` per chiamata ([PRD.md#L116](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L116), [#L117](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L117), [#L118](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L118)).
- **Correttezza** — la decidono i test, mai un modello ([PRD.md#L115](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L115)).

## Criteri di accettazione

- [ ] Un test dimostra che i tool per le azioni "mai" (rispondere a un item, consegnare un esame, leggere i test nascosti) non si possono registrare.
- [ ] `defaultTools: false` e un file per tool in `apps/web/agent`.

## File probabilmente coinvolti

- `apps/web/agent/`
- `packages/contracts/`

## Dipendenze

- Prima: **Scaffold the monorepo from the Fluently template** (#5).
- Dopo: **Explain tracebacks in plain words** (#24), **Build the tutor drawer with graded hints** (#25), **Draft exercises with the exercise agent** (#34).

## Schermate coinvolte

Nessuna: è l'impianto dell'agente, senza interfaccia. Il pannello del tutor (C4) è in #25.

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti e test verdi.
- [ ] Skill da usare: `eve-agent`.
- [ ] Eval dell'agente verde.
- [ ] Identità presa dalla sessione, mai dall'input del tool (RLS con `withUser`, [PRD.md#L138](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L138)).

Stima: 3 punti (circa un giorno) · Fonti: tasks.md, PRD.md
