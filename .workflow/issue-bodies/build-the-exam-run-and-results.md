Sprint 3 — Test d'ingresso, esame e beta online · priority: P1 · Epic Exams · US-14. È il momento in cui un livello si guadagna: senza l'esame il percorso non porta a una promozione, e il risultato non superato e la prontezza all'esame si appoggiano qui.

**Cosa fare:** costruire `/app/exam` con E1 (introduzione con le regole fisse), E2 (esame in corso con timer, senza tutor e con l'incolla bloccato) ed E3 (promosso, nuovo livello). Il codice si corregge nella sandbox server con i test nascosti; a ogni avvio e promozione partono `exam_started` ed `exam_passed`.
Riferimento: [tasks.md#L184](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L184)

## Cosa è stato deciso

- **Regole** — fisse e scritte prima, funzioni pure, test nascosti ([PRD.md#L37](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L37)); le soglie vengono da **Implement the exam rules as pure functions** (#29).
- **Correzione** — nella sandbox server di Vercel in fra1, rete deny-all, 5 secondi e 128 MB per esecuzione ([PRD.md#L149](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L149)); i test nascosti non vanno mai nel browser ([PRD.md#L35](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L35)). La porta `SandboxRunner` è nella PR #1.
- **Chi decide** — la correttezza del codice la decidono i test, mai un modello ([PRD.md#L115](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L115)); solo P4 e P5 aggiungono la rubrica dell'assessor ([PRD.md#L91](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L91)).
- **Niente tutor** — rispondere a un item o consegnare un esame è un'azione "mai" per l'agente ([PRD.md#L107](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L107), [PRD.md#L108](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L108)); E2 mostra l'editor senza tutor ([screen-inventory.md#L51](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L51)).
- **Niente incolla** — il codice dell'esame si scrive nell'editor dell'app ([PRD.md#L94](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L94)); incolla disabilitato nell'editor in esame ([DESIGN.md#L269](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L269)).
- **Versioni** — tre versioni per esame, si sceglie una non ancora vista ([PRD.md#L93](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L93)); un ricaricamento riprende la stessa versione ([tasks.md#L185](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L185)).
- **Test nascosti a schermo** — solo numero ed esito, mai il contenuto ([DESIGN.md#L279](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L279)).
- **Livello guadagnato** — il badge passa a Pass Wash con testo Pass Green ([DESIGN.md#L309](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L309)); il verde è solo per i progressi davvero guadagnati ([DESIGN.md#L329](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L329)).
- **Eventi** — `exam_started` ed `exam_passed` ([PRD.md#L124](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L124)).
- **Componenti** — solo primitive del registry `@ui-agent`; editor e pannello test dal kit ([PRD.md#L141](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L141)).

## Criteri di accettazione

- [ ] E1 con regole fisse, parti, niente incolla e niente tutor; E2 con parte, timer ed editor senza tutor; E3 con il nuovo livello, come le tavole E1–E3.
- [ ] Il codice si corregge nella sandbox server; i test nascosti restano sul server.
- [ ] Incolla dall'esterno bloccato nell'editor dell'esame; nessun accesso al tutor.
- [ ] Un ricaricamento riprende la stessa versione dell'esame.
- [ ] Stati di caricamento ed errore di E2 come da inventario.
- [ ] `exam_started` all'avvio e `exam_passed` alla promozione.
- [ ] Testi in inglese e italiano con next-intl.

## File probabilmente coinvolti

- `apps/web/app/[locale]/app/exam/`
- `packages/services/`

## Dipendenze

- Prima: **Scaffold the monorepo from the Fluently template** (#5), **Add the sandbox package with Pyodide and Vercel Sandbox runners** (#6), **Write the P1 curriculum and the first item lot** (#7), **Generate the PyLab theme from DESIGN.md and wire it into apps/web** (#8), **Build the code-editor kit components** (#10), **Bootstrap the eve agent with the authority table** (#11), **Implement the exam rules as pure functions** (#29).
- Dopo: **Build the not-passed result and path update** (#31), **Compute exam readiness on the path** (#28).

## Schermate coinvolte

Area E del canvas: E1 (introduzione), E2 (esame in corso), E3 (promosso). [Canvas](https://claude.ai/artifact/AG7gU8PiBnAdwAEhJcR4iT), PNG in [docs/wireframes/png](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/png).

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti e test verdi (unit, e2e dell'esame con ricaricamento).
- [ ] `spec-review` sul diff.
- [ ] Tavole del canvas approvate prima del codice (approvate il 14 dicembre 2026).
- [ ] i18n en/it completa, solo primitive del registry, nessun colore scritto a mano.

Stima: 5 punti (2–3 giorni) · Fonti: PRD.md, DESIGN.md, screen-inventory.md, tasks.md
