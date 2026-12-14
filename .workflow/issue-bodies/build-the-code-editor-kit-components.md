Sprint 1 — Fondamenta · priority: P1 · Epic Setup. Sono i quattro componenti che mancano al registry e senza cui non si scrive codice: lezione, test d'ingresso, esame e console degli item li usano tutti.

**Cosa fare:** costruire i quattro componenti mancanti, editor di codice (CodeMirror 6, Python, JetBrains Mono), pannello output e test, visualizzatore di traceback, diff con la soluzione, e promuoverli nel kit ui-agent.
Riferimento: [tasks.md#L34](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L34)

## Cosa è stato deciso

- **Nel kit** — editor, pannello output e test, traceback e diff sono componenti nuovi del kit `@ui-agent` ([PRD.md#L141](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L141), [PROJECT.md#L47](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PROJECT.md#L47)).
- **Editor** — superficie bianca (Night Ink in scuro), raggio 12px, JetBrains Mono 14px/1.6, numeri di riga in Iron, riga attiva in Cyan Mist, segno in Fail Red sulla riga del traceback; incolla disattivato negli esami; aggiunto al kit come eccezione motivata ([DESIGN.md#L269](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L269)).
- **Run Bar** — sotto l'editor con Esegui, Reset, Aiuto e lo stato in mono 13px (`3/5 tests passed · 42 ms`) ([DESIGN.md#L274](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L274)); scorciatoia `⌘ ↵` in un `Kbd` ([#L264](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L264)).
- **Pannello test** — una riga per test: segno, nome in mono, atteso e ricevuto per un fallimento; i test nascosti mostrano solo numero ed esito ([DESIGN.md#L279](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L279)).
- **Console** — stdout in Graphite, stderr in Fail Red, scorre dopo 12 righe ([DESIGN.md#L289](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L289)).
- **Traceback** — intestazione su Fail Wash con tipo di eccezione e messaggio, riga dello studente evidenziata e cliccabile, pulsante "Spiegami l'errore" che chiede al tutor ([DESIGN.md#L294](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L294)).
- **Diff** — solo a esercizio chiuso o soluzione chiesta; due colonne su desktop, unificato su telefono ([DESIGN.md#L297](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L297), [#L299](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L299)).
- **Celebrazione** — barra "All tests passed" su Pass Wash quando tutti i test sono verdi, nessuna animazione oltre una dissolvenza di 200 ms ([DESIGN.md#L284](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L284)).

## Criteri di accettazione

- [ ] Uso completo da tastiera, etichette per lettori di schermo, sicuri in RTL, chiaro e scuro.
- [ ] Esegui con ⌘↵.
- [ ] Stati di sola lettura e disattivato.

## File probabilmente coinvolti

- `apps/web/components/code/`
- registry `lukedj78/ui-agent`

## Dipendenze

- Prima: **Scaffold the monorepo from the Fluently template** (#5), **Generate the PyLab theme from DESIGN.md and wire it into apps/web** (#8).
- Dopo: **Add the /dev design-system showcase route** (#9), **Build the lesson flow** (#22), **Explain tracebacks in plain words** (#24), **Build the placement run with closed and code items** (#16), **Build the exam run and results** (#30), **Build the item bank and test console** (#33).

## Schermate coinvolte

Tavola del design system (00-design-system); i componenti compaiono in C2, C3, B3, E2 e I3. [Canvas](https://claude.ai/artifact/AG7gU8PiBnAdwAEhJcR4iT), PNG in [docs/wireframes/png](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/png).

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti e test verdi (unit, tastiera, axe).
- [ ] Skill da usare: `promote-component`.
- [ ] Tavole del canvas approvate prima del codice (approvate il 14 dicembre 2026).
- [ ] i18n en/it completa, solo primitive del registry, nessun colore scritto a mano.

Stima: 5 punti (2–3 giorni) · Fonti: tasks.md, DESIGN.md, PRD.md, PROJECT.md
