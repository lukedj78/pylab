Sprint 4 — Beta completa · priority: P2 · Epic Daily practice · US-12. Chiude la sessione con cosa migliorare e registra l'evento di attivazione, su cui si misura la beta.

**Cosa fare:** costruire la schermata C5 `/app/lesson/[id]/done`: una cosa da ricordare, gli errori della sessione, continuare o fermarsi. Registra `session_completed` e aggiorna l'obiettivo settimanale.
Riferimento: [tasks.md#L161](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L161)

## Cosa è stato deciso

- **Riepilogo errori** — a fine sessione si vede cosa migliorare ([PRD.md#L59](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L59)).
- **C5** — una cosa da ricordare, continuare o fermarsi, stato successo ([screen-inventory.md#L36](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L36)).
- **Evento** — `session_completed` ([PRD.md#L124](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L124)).
- **Attivazione** — la prima sessione completata dopo il test d'ingresso è l'evento di attivazione ([PRD.md#L122](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L122)); su di esso si misurano D7 e D30 ([PRD.md#L123](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L123)).
- **Obiettivo settimanale** — si aggiorna a fine sessione; la gamification è solo questo e le settimane di fila ([PRD.md#L19](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L19)).
- **Niente festeggiamenti** — niente coriandoli, mascotte o suoni ([DESIGN.md#L339](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L339)).
- **Un'azione** — un solo pulsante primario per vista ([DESIGN.md#L327](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L327)).

## Criteri di accettazione

- [ ] C5 mostra una cosa da ricordare, gli errori della sessione e le scelte continuare o fermarsi.
- [ ] Evento `session_completed` registrato; l'evento di attivazione parte alla prima sessione dopo il test d'ingresso.
- [ ] Obiettivo settimanale aggiornato.
- [ ] Come la tavola C5; testi in inglese e italiano con next-intl.

## File probabilmente coinvolti

- `apps/web/app/[locale]/app/lesson/[id]/done/`

## Dipendenze

- Prima: **Build the lesson flow** (#22), **Store code submissions with derived verdicts** (#23), **Port progress-policy and the path model** (#19).
- Dopo: nessuna issue dipende da questa.

## Schermate coinvolte

Area C del canvas: C5 (lezione completata). [Canvas](https://claude.ai/artifact/AG7gU8PiBnAdwAEhJcR4iT), PNG in [docs/wireframes/png](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/png).

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti e test verdi (unit, e2e dalla lezione a C5).
- [ ] `spec-review` sul diff.
- [ ] Tavole del canvas approvate prima del codice (approvate il 14 dicembre 2026).
- [ ] i18n en/it completa, solo primitive del registry, nessun colore scritto a mano.

Stima: 2 punti (circa mezza giornata) · Fonti: PRD.md, DESIGN.md, screen-inventory.md, tasks.md
