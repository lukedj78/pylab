Sprint 3 — Test d'ingresso, esame e beta online · priority: P1 · Epic Exams · US-14. Le regole fisse sono ciò che dà valore al livello; la corsa d'esame, il risultato e la prontezza le leggono da qui.

**Cosa fare:** scrivere le regole d'esame come funzioni pure nel pacchetto `exam`: soglie per banda (65% sugli item chiusi, N esercizi di codice su M, 2 bug), promozione parziale valida 30 giorni, nuovo tentativo dopo 7 giorni e 5 sessioni, tre versioni per esame.
Riferimento: [tasks.md#L179](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L179)

## Cosa è stato deciso

- **Regole fisse** — scritte prima, funzioni pure, test nascosti ([PRD.md#L37](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L37)).
- **Leggere codice e concetti** — promosso con almeno il 65% giusto ([PRD.md#L88](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L88)).
- **Scrivere codice** — 3–4 esercizi; promosso se passano tutti i test in almeno N su M ([PRD.md#L89](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L89)): 3 su 4 in P1–P3, 2 su 3 più progetto finale in P4–P5 ([PRD.md#L151](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L151)).
- **Debug** — 2 bug da correggere, verificati dai test ([PRD.md#L90](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L90)).
- **P4 e P5** — progetto finale con i test più la rubrica dell'assessor, due run e un terzo se discordano ([PRD.md#L91](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L91)); `code_review` su Sonnet solo per il progetto finale ([PRD.md#L116](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L116)).
- **Tutte le abilità** — promozione parziale valida 30 giorni; nuovo tentativo dopo 7 giorni e 5 sessioni, ripete solo le abilità non superate ([PRD.md#L92](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L92)).
- **Versioni** — tre per esame, si sceglie una non ancora vista ([PRD.md#L93](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L93)).
- **Correttezza** — la decidono i test, mai un modello ([PRD.md#L115](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L115)).
- **Da tarare** — bande e soglie si tarano dopo i primi utenti ([PRD.md#L157](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L157)); per questo le regole sono versionate ([tasks.md#L180](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L180)).

## Criteri di accettazione

- [ ] Soglie per banda, promozione parziale, nuovo tentativo e tre versioni implementati come funzioni pure.
- [ ] Test table-driven per ogni banda.
- [ ] Regole versionate.
- [ ] Nessun modello coinvolto, tranne la rubrica di P4–P5.

## File probabilmente coinvolti

- `packages/exam/`
- `packages/contracts/`

## Dipendenze

- Prima: **Scaffold the monorepo from the Fluently template** (#5, PR #3 già in main).
- Dopo: **Build the exam run and results** (#30), **Build the not-passed result and path update** (#31), **Compute exam readiness on the path** (#28).

## Schermate coinvolte

Nessuna: è logica pura. Le regole compaiono in E1 (intro dell'esame) e decidono E3 ed E4.

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti e test verdi (unit table-driven).
- [ ] `spec-review` sul diff.
- [ ] Confini di `boundaries.json` rispettati: nessun accesso al database né a modelli.

Stima: 3 punti (circa un giorno) · Fonti: PRD.md, tasks.md
