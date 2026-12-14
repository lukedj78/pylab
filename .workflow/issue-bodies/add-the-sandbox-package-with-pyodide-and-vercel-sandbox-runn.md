Sprint 1 — Fondamenta · priority: P1 · Epic Setup. Senza sandbox non si corregge niente: lezione, test d'ingresso, esami e CI degli item eseguono codice qui. Il lavoro è nella PR #1, aperta e in corso di merge.

**Cosa fare:** aggiungere il pacchetto `packages/sandbox` con una sola porta `SandboxRunner` e due runner: Pyodide in un Web Worker per la pratica, Vercel Sandbox in fra1 con rete deny-all per test d'ingresso ed esami.
Riferimento: [tasks.md#L14](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L14)

## Cosa è stato deciso

- **Porta unica** — un'unica porta `SandboxRunner` dietro cui stanno entrambi i runner ([tasks.md#L14](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L14)).
- **Due livelli** — Pyodide nel browser per la pratica, sandbox server a rete chiusa con limiti di tempo e memoria per test d'ingresso ed esami ([PRD.md#L35](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L35)).
- **Test nascosti** — non vanno mai nel browser ([PRD.md#L35](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L35)); il pannello mostra solo numero ed esito dei test nascosti ([DESIGN.md#L279](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L279)).
- **Sandbox server** — sandbox di Vercel/eve in fra1, rete deny-all; limiti iniziali 5 secondi e 128 MB per esecuzione, da tarare ([PRD.md#L149](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L149)).
- **Test di sicurezza** — timeout, memoria, rete chiusa e codice malevolo (`while True`, `import os; os.system`) ([PRD.md#L143](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L143)).
- **Correttezza** — la decidono i test, mai un modello ([PRD.md#L115](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L115)).
- **Tetti** — esecuzioni in sandbox server limitate per persona al giorno ([PRD.md#L117](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L117)); i limiti definitivi sono una domanda aperta ([#L156](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L156)).
- **Ripiego** — quando Python non parte nel browser la lezione passa alla sandbox server (X7) ([screen-inventory.md#L81](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L81)).

## Criteri di accettazione

- [ ] Test di timeout, memoria, rete chiusa e codice malevolo verdi su entrambi i runner.
- [ ] I test nascosti non arrivano mai nel browser.

## File probabilmente coinvolti

- `packages/sandbox/`

## Dipendenze

- Prima: **Scaffold the monorepo from the Fluently template** (#5).
- Dopo: **Build the lesson flow** (#22), **Build the placement run with closed and code items** (#16), **Build the exam run and results** (#30), **Run every item's reference solution in CI** (#32), **Build the item bank and test console** (#33).

## Schermate coinvolte

Nessuna: è un pacchetto senza interfaccia. Il banner X7 (Python non parte) è in #22.

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti e test verdi in CI su entrambi i runner.
- [ ] PR #1 rivista e unita in main.
- [ ] `spec-review` sul diff.

Stima: 8 punti (circa una settimana) · Fonti: tasks.md, PRD.md, DESIGN.md, screen-inventory.md
