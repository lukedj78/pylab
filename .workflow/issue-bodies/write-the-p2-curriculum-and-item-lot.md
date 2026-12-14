Sprint 4 — Beta completa · priority: P2 · Epic Content and admin · US-16. Dà contenuto alla seconda banda: senza il P2 chi finisce il P1 o entra in P2 dal test d'ingresso non ha lezioni.

**Cosa fare:** scrivere gli obiettivi P2, 5 moduli e gli item con test, come per il P1 (PR #2). Il report degli item va nella PR.
Riferimento: [tasks.md#L217](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L217)

## Cosa è stato deciso

- **Banda** — P2 Base (26–42): funzioni, liste, dizionari, stringhe, file ([PRD.md#L27](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L27)).
- **Obiettivi** — scritti come "so fare" verificabili nel pacchetto `curriculum` ([PRD.md#L31](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L31)).
- **Struttura** — moduli di 4–6 lezioni più un mini-progetto, lezione di circa 10 minuti ([PRD.md#L13](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L13)); ogni lezione: concetto con esempio, 3 esercizi, verifica ([PRD.md#L14](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L14)).
- **Abilità** — leggere codice, scrivere codice, debug, concetti ([PRD.md#L32](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L32)); tipi di item e correzione come nella tabella ([PRD.md#L76](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L76)).
- **Item** — id permanente, livello, obiettivo, testo in inglese e italiano, codice unico, soluzione di riferimento e test ([PRD.md#L84](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L84)).
- **Controlli** — gli stessi del P1: ogni soluzione di riferimento passa i suoi test in CI, report per modulo e obiettivo ([tasks.md#L20](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L20), [tasks.md#L218](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L218)).
- **Lingua del codice** — il codice resta in inglese ([PRD.md#L142](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L142)).
- **Niente runtime** — gli item si scrivono prima, mai generati per test ed esami ([PRD.md#L129](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L129)).

## Criteri di accettazione

- [ ] Obiettivi P2, 5 moduli e item con test nel pacchetto `curriculum`.
- [ ] Ogni soluzione di riferimento passa i suoi test in CI.
- [ ] Report degli item per modulo e obiettivo nella PR.

## File probabilmente coinvolti

- `packages/curriculum/`

## Dipendenze

- Prima: **Write the P1 curriculum and the first item lot** (#7, PR #2), **Run every item's reference solution in CI** (#32).
- Dopo: nessuna task dipende da questa.

## Schermate coinvolte

Nessuna: è una task di contenuti senza interfaccia.

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti; eval delle soluzioni di riferimento verde in CI.
- [ ] Report degli item nella PR, solo con id e numeri.
- [ ] `spec-review` sul diff.

Stima: 8 punti (circa una settimana) · Fonti: PRD.md, tasks.md
