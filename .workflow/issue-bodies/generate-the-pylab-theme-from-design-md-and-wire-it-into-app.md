Sprint 1 — Fondamenta · priority: P1 · Epic Setup. Ogni schermata usa questo tema: finché non c'è, nessuna issue di interfaccia può partire senza colori scritti a mano.

**Cosa fare:** eseguire il generatore di ui-agent su `.workflow/DESIGN.md` (base paper, chiaro e scuro), installare le primitive del registry in `apps/web` e sostituire i colori di Fluently nei template delle email.
Riferimento: [tasks.md#L24](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L24)

## Cosa è stato deciso

- **Identità** — banco di laboratorio alla luce del giorno: superficie bianca su pagina ardesia chiara, linee sottili invece delle ombre, colore solo dove cambia lo stato ([DESIGN.md#L165](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L165)).
- **Ciano** — Run Cyan è il pulsante di esecuzione e l'unica azione primaria per vista; il testo sopra è Night Ink, mai bianco ([DESIGN.md#L171](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L171)).
- **Verde e rosso** — solo per test e stati, mai decorativi ([DESIGN.md#L329](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L329), [#L338](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L338)).
- **Viola** — tutto quello che scrive un agente, sempre con la parola "stima" o il nome del tutor ([DESIGN.md#L186](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L186)).
- **Scuro** — ogni ruolo ha il suo valore scuro; ogni testo arriva a 4.5:1 sulla sua superficie in entrambi i modi ([DESIGN.md#L188](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L188)).
- **Tipografia** — IBM Plex Sans per quello che legge una persona, JetBrains Mono per quello che legge il computer ([DESIGN.md#L192](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L192), [#L199](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L199)).
- **Superfici** — piatte, separate da linee Porcelain; una sola ombra, per popup ed editor della pagina pubblica ([DESIGN.md#L251](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L251)).
- **Componenti** — UI solo dal registry `@ui-agent` (ui-sdk, 56 componenti con nomi shadcn); se manca una variante si aggiunge prima in DESIGN.md ([PRD.md#L141](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L141), [PROJECT.md#L48](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PROJECT.md#L48), [DESIGN.md#L341](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L341)).
- **Email** — i template ereditati da Fluently prendono i colori di PyLab ([tasks.md#L24](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L24)).

## Criteri di accettazione

- [ ] 82 token generati.
- [ ] Contrasto AA in chiaro e in scuro.
- [ ] Nessun colore scritto a mano fuori dal tema.
- [ ] `design_lint_gate` verde.

## File probabilmente coinvolti

- `apps/web/app/globals.css`
- `apps/web/components/ui/`
- `packages/email-templates/`

## Dipendenze

- Prima: **Scaffold the monorepo from the Fluently template** (#5).
- Dopo: **Add the /dev design-system showcase route** (#9), **Build the code-editor kit components** (#10), **Build the beta landing, sign-in and code pages** (#12), **Build the invite flow and the admin users and invites pages** (#14), **Build the lesson flow** (#22) e ogni altra issue di interfaccia.

## Schermate coinvolte

Tavola del design system del canvas (00-design-system). [Canvas](https://claude.ai/artifact/AG7gU8PiBnAdwAEhJcR4iT), PNG in [docs/wireframes/png](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/png).

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti, `design_lint_gate` verde.
- [ ] Skill da usare: `design-md-to-app`.
- [ ] Tavole del canvas approvate prima del codice (approvate il 14 dicembre 2026).
- [ ] Solo primitive del registry, chiaro e scuro curati allo stesso modo.

Stima: 3 punti (circa un giorno) · Fonti: tasks.md, DESIGN.md, PRD.md, PROJECT.md
