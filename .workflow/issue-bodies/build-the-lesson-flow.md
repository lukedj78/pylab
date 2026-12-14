Sprint 2 — Accesso e lezione · priority: P1 · Epic Daily practice · US-8. È il cuore del prodotto: senza la lezione non c'è pratica quotidiana, e ripasso, tutor ed esami si appoggiano qui.

**Cosa fare:** costruire la pagina `/app/lesson/[id]` con il flusso fisso della lezione: concetto con un esempio da eseguire, 3 esercizi di difficoltà crescente, verifica. Su desktop tre colonne, su telefono una. Il codice gira con Pyodide nel browser, con la barra di avvio di Python, il banner offline e il passaggio alla sandbox server quando Python non parte.
Riferimento: [tasks.md#L124](https://github.com/lukedj78/pylab/blob/807683b40b1ee4c922cc215c73262016bf6b6469/.workflow/tasks.md#L124)

## Cosa è stato deciso

- **Flusso della lezione** — sempre uguale: concetto con esempio eseguibile, 3 esercizi che salgono di difficoltà, verifica ([PRD.md#L14](https://github.com/lukedj78/pylab/blob/807683b40b1ee4c922cc215c73262016bf6b6469/.workflow/PRD.md#L14)).
- **Layout** — desktop in tre colonne: schema e riassunto a sinistra (260px), consegna al centro (400px), editor, feedback e test a destra. Telefono tutto in colonna ([PRD.md#L16](https://github.com/lukedj78/pylab/blob/807683b40b1ee4c922cc215c73262016bf6b6469/.workflow/PRD.md#L16), [DESIGN.md#L323](https://github.com/lukedj78/pylab/blob/807683b40b1ee4c922cc215c73262016bf6b6469/.workflow/DESIGN.md#L323)).
- **Feedback** — una frase in italiano semplice; il messaggio di Python resta chiuso, a un clic ([PRD.md#L18](https://github.com/lukedj78/pylab/blob/807683b40b1ee4c922cc215c73262016bf6b6469/.workflow/PRD.md#L18)).
- **Correzione** — un esercizio è giusto solo se tutti i test sono verdi; nessun modello decide la correttezza ([PRD.md#L81](https://github.com/lukedj78/pylab/blob/807683b40b1ee4c922cc215c73262016bf6b6469/.workflow/PRD.md#L81)).
- **Sandbox** — in pratica Pyodide nel browser; i test nascosti non arrivano mai nel browser ([PRD.md#L35](https://github.com/lukedj78/pylab/blob/807683b40b1ee4c922cc215c73262016bf6b6469/.workflow/PRD.md#L35)). La porta `SandboxRunner` è nella PR #1.
- **Componenti** — solo primitive del registry `@ui-agent`; editor (CodeMirror 6), pannello test, traceback e diff vengono dal kit ([PRD.md#L141](https://github.com/lukedj78/pylab/blob/807683b40b1ee4c922cc215c73262016bf6b6469/.workflow/PRD.md#L141)).
- **Tutor** — pulsante "Tutor" nell'intestazione, pannello chiuso di default; il contenuto è un'altra issue ([PRD.md#L17](https://github.com/lukedj78/pylab/blob/807683b40b1ee4c922cc215c73262016bf6b6469/.workflow/PRD.md#L17)).
- **Evento** — `exercise_submitted` con l'esito a ogni consegna ([PRD.md#L124](https://github.com/lukedj78/pylab/blob/807683b40b1ee4c922cc215c73262016bf6b6469/.workflow/PRD.md#L124)).
- **Stati** — caricamento con la barra "Preparo Python nel browser…", offline (X4) e Python che non parte (X7) ([screen-inventory.md#L78](https://github.com/lukedj78/pylab/blob/807683b40b1ee4c922cc215c73262016bf6b6469/docs/wireframes/screen-inventory.md#L78), [#L81](https://github.com/lukedj78/pylab/blob/807683b40b1ee4c922cc215c73262016bf6b6469/docs/wireframes/screen-inventory.md#L81)).
- *Proposta* — testo della lezione dalla cache subito; editor attivo quando Python è pronto (2–4 s la prima volta). Non è scritto nel PRD, viene dalla tavola C2-loading.

## Criteri di accettazione

- [ ] Concetto, 3 esercizi e verifica nell'ordine fisso, con avanzamento e passo corrente nell'intestazione.
- [ ] Desktop 1440 a tre colonne e telefono 390 in colonna, come le tavole C2.
- [ ] "Esegui" mostra l'output; "Controlla" mostra i test (passati e falliti) e una frase di feedback.
- [ ] Giusto solo con tutti i test verdi; il messaggio originale di Python è chiuso di default.
- [ ] Scheletro durante il caricamento, banner offline che lascia eseguire il codice e salva dopo, passaggio alla sandbox server se Pyodide non parte.
- [ ] `exercise_submitted` registrato con l'esito.
- [ ] Testi in inglese e italiano con next-intl; uso completo da tastiera (Esegui con ⌘↵).

## File probabilmente coinvolti

- `apps/web/app/[locale]/app/lesson/[id]/`
- `apps/web/components/code/` (dal kit)
- `packages/services/`

## Dipendenze

- Prima: **Scaffold the monorepo from the Fluently template** (#5), **Add the sandbox package with Pyodide and Vercel Sandbox runners** (#6), **Write the P1 curriculum and the first item lot** (#7), **Generate the PyLab theme from DESIGN.md and wire it into apps/web** (#8), **Build the code-editor kit components** (#10), **Store code submissions with derived verdicts** (#23).
- Dopo: **Explain tracebacks in plain words** (#24), **Build the tutor drawer with graded hints** (#25), **Build the lesson-completed screen**.

## Schermate coinvolte

Area C del canvas: C2 (concetto, esercizio, giusto), C2-loading, X4 offline, X7 Python non parte. [Canvas](https://claude.ai/artifact/AG7gU8PiBnAdwAEhJcR4iT), PNG in [docs/wireframes/png](https://github.com/lukedj78/pylab/blob/807683b40b1ee4c922cc215c73262016bf6b6469/docs/wireframes/png).

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti e test verdi (unit, e2e del flusso completo).
- [ ] `spec-review` sul diff.
- [ ] Tavole del canvas approvate prima del codice (approvate il 14 dicembre 2026).
- [ ] i18n en/it completa, solo primitive del registry, nessun colore scritto a mano.

Stima: 8 punti (circa una settimana) · Fonti: PRD.md, DESIGN.md, screen-inventory.md, tasks.md
