Sprint 4 — Beta completa · priority: P2 · Epic Exams · US-13. Dice quando si è pronti per l'esame, così nessuno lo tenta troppo presto.

**Cosa fare:** calcolare la prontezza per l'esame dagli obiettivi coperti, in `progress-policy`. La card dell'esame su D1 e C1 si apre solo quando tutti i moduli della banda sono finiti.
Riferimento: [tasks.md#L171](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L171)

## Cosa è stato deciso

- **Prontezza** — si calcola dagli obiettivi coperti; la card si apre solo con tutti i moduli della banda finiti ([tasks.md#L171](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L171)).
- **Obiettivi** — ogni banda è scritta come obiettivi "so fare" verificabili nel `curriculum` ([PRD.md#L31](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L31)).
- **Esame a fine livello** — l'esame arriva alla fine del livello ([PRD.md#L13](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L13)).
- **Regole in codice** — l'agente progress non usa modelli ([PRD.md#L36](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L36)).
- **Stati della card** — bloccata, pronta, data del nuovo tentativo ([tasks.md#L172](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L172)).
- **Nuovo tentativo** — si apre dopo 7 giorni e 5 sessioni sugli obiettivi mancati ([PRD.md#L92](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L92)).
- **Schermate** — C1 e D1 coprono US-13 ([screen-inventory.md#L32](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L32), [#L43](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L43)); la card porta all'intro E1 ([screen-inventory.md#L50](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L50)).

## Criteri di accettazione

- [ ] Regola della prontezza in codice, con test.
- [ ] La card dell'esame su D1 e C1 si apre solo quando tutti i moduli della banda sono finiti.
- [ ] La card ha tre stati: bloccata, pronta, data del nuovo tentativo.
- [ ] Testi in inglese e italiano con next-intl.

## File probabilmente coinvolti

- `packages/progress-policy/`
- `apps/web/app/[locale]/app/path/`

## Dipendenze

- Prima: **Port progress-policy and the path model** (#19), **Implement the exam rules as pure functions** (#29), **Build the Today page** (#20), **Build the Path page and change-path dialog** (#21).
- Dopo: **Build the not-passed result and path update** (#31), che mostra la stessa data del nuovo tentativo.

## Schermate coinvolte

Area C e area D del canvas: la card dell'esame su C1 (Oggi) e D1 (Percorso). [Canvas](https://claude.ai/artifact/AG7gU8PiBnAdwAEhJcR4iT), PNG in [docs/wireframes/png](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/png).

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti e test verdi (unit sulla regola, e2e della card).
- [ ] `spec-review` sul diff.
- [ ] Tavole del canvas approvate prima del codice (approvate il 14 dicembre 2026).
- [ ] i18n en/it completa, solo primitive del registry, nessun colore scritto a mano.

Stima: 2 punti (circa mezza giornata) · Fonti: PRD.md, screen-inventory.md, tasks.md
