Sprint 2 — Accesso e lezione · priority: P1 · Epic Daily practice · US-7. Decide cosa fare oggi: la pagina Oggi, il Percorso, il ripasso e la prontezza per l'esame leggono le regole da qui.

**Cosa fare:** portare i pacchetti puri `progress-policy`, `paths` e `learner-model`: prossima lezione, mix di ripasso, obiettivo settimanale e settimane di fila. I percorsi P1→P2, P2→P3, … si costruiscono dal curriculum.
Riferimento: [tasks.md#L106](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L106)

## Cosa è stato deciso

- **Regole in codice** — l'agente progress usa regole in codice, nessun modello ([PRD.md#L36](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L36)); pianificare la prossima sessione è un'azione "da solo" ([PRD.md#L103](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L103)).
- **Sessione** — 10–15 minuti al giorno, scelta da `progress-policy`, con ripasso FSRS ([PRD.md#L34](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L34)).
- **Struttura** — livello P1–P5 → moduli (4–6 lezioni più un mini-progetto) → lezione di circa 10 minuti → passi; esame alla fine del livello ([PRD.md#L13](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L13)).
- **Ripasso** — 2 minuti a inizio sessione ([PRD.md#L14](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L14)).
- **Percorso lineare** — Oggi mostra la lezione di oggi, i moduli del livello e la mappa del modulo corrente ([PRD.md#L15](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L15)).
- **Gamification leggera** — solo obiettivo settimanale e settimane di fila ([PRD.md#L19](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L19)).
- **Pacchetti puri** — niente database né modelli; `services` è l'unica porta del dominio ([PRD.md#L137](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L137)); confini imposti da `boundaries.json` in CI ([PRD.md#L136](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L136)).
- **Curriculum** — gli obiettivi "so fare" di ogni banda stanno nel pacchetto `curriculum` ([PRD.md#L31](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L31)); il curriculum P1 è nella PR #2.

## Criteri di accettazione

- [ ] `progress-policy` calcola prossima lezione, mix di ripasso, obiettivo settimanale e settimane di fila.
- [ ] I percorsi P1→P2 … sono costruiti dal curriculum.
- [ ] Regole in codice, nessun modello.
- [ ] Test per inizio, metà modulo, fine modulo e pronto per l'esame.

## File probabilmente coinvolti

- `packages/progress-policy/`
- `packages/paths/`
- `packages/learner-model/`

## Dipendenze

- Prima: **Scaffold the monorepo from the Fluently template** (#5, PR #3 già in main), **Write the P1 curriculum and the first item lot** (#7, PR #2).
- Dopo: **Build the Today page** (#20), **Build the placement result and path assignment** (#17), **Build the Path page and change-path dialog** (#21), **Add FSRS review and the review page** (#26), **Build the lesson-completed screen** (#27), **Compute exam readiness on the path** (#28).

## Schermate coinvolte

Nessuna: è logica pura. Le sue regole alimentano C1 (Oggi) e D1 (Percorso).

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti e test verdi (unit).
- [ ] `spec-review` sul diff.
- [ ] Confini di `boundaries.json` rispettati: nessun accesso al database né a modelli.

Stima: 5 punti (2–3 giorni) · Fonti: PRD.md, tasks.md
