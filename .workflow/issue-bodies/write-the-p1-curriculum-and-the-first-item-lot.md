Sprint 1 — Fondamenta · priority: P1 · Epic Setup. Senza contenuti non c'è niente da imparare né da misurare: lezione, test d'ingresso, percorso e CI degli item leggono questo pacchetto. Il lavoro è nella PR #2, aperta e in corso di merge.

**Cosa fare:** scrivere gli obiettivi di P1 e il primo lotto di contenuti: 3 moduli da 4–5 lezioni più un mini-progetto, 59 item con soluzione di riferimento e test.
Riferimento: [tasks.md#L19](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L19)

## Cosa è stato deciso

- **Banda P1** — Fondamenti, 10–25 sulla scala interna: variabili, tipi, condizioni, cicli ([PRD.md#L26](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L26)).
- **Obiettivi** — ogni banda è scritta come obiettivi "so fare" verificabili nel pacchetto `curriculum` ([PRD.md#L31](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L31)).
- **Struttura** — livello → moduli (4–6 lezioni più un mini-progetto) → lezione di circa 10 minuti → passi ([PRD.md#L13](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L13)).
- **Lezione sempre uguale** — concetto con un esempio da eseguire, 3 esercizi che salgono di difficoltà, verifica ([PRD.md#L14](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L14)).
- **Abilità e tipi di item** — leggere codice, scrivere codice, debug, concetti; scelta multipla, "cosa stampa", completamento, esercizio con test nascosti, bug da correggere ([PRD.md#L32](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L32), [#L76](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L76)).
- **Item** — id permanente, livello, obiettivo, testo in inglese e italiano, codice unico, soluzione di riferimento e test; un item riscritto prende un id nuovo ([PRD.md#L84](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L84)).
- **Riservatezza** — messaggi, commit e PR riportano solo i numeri degli item, mai il testo ([PRD.md#L84](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L84)).
- **Lingua** — lingua dell'interfaccia separata da quella dei contenuti; il codice resta in inglese ([PRD.md#L142](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L142)).
- **Verifica** — a ogni PR un eval esegue la soluzione di riferimento di ogni item contro i suoi test ([PRD.md#L143](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L143)).

## Criteri di accettazione

- [ ] La soluzione di riferimento di ogni item di codice passa i suoi test in CI.
- [ ] Report degli item per modulo e per obiettivo.
- [ ] 3 moduli da 4–5 lezioni più un mini-progetto, 59 item con soluzione e test.

## File probabilmente coinvolti

- `packages/curriculum/`

## Dipendenze

- Prima: **Scaffold the monorepo from the Fluently template** (#5), **Add the sandbox package with Pyodide and Vercel Sandbox runners** (#6).
- Dopo: **Build the lesson flow** (#22), **Port the IRT engine into an assessment package** (#15), **Port progress-policy and the path model** (#19), **Run every item's reference solution in CI** (#32), **Write the P2 curriculum and item lot** (#35).

## Schermate coinvolte

Nessuna: sono contenuti e test, senza interfaccia.

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti e test verdi in CI.
- [ ] PR #2 rivista e unita in main, senza testo degli item nei messaggi.
- [ ] `spec-review` sul diff.

Stima: 8 punti (circa una settimana) · Fonti: tasks.md, PRD.md
