Sprint 3 — Test d'ingresso, esame e beta online · priority: P1 · Epic Placement test · US-5. Chiude il test d'ingresso: senza risultato non c'è un percorso assegnato, e Oggi, Percorso e la lezione non sanno da dove partire.

**Cosa fare:** costruire la schermata B4 `/app/placement/result`: livello sulla scala P, barre per abilità, nota del tutor e il pulsante "Inizia il percorso". Alla fine scrive banda e percorso in `user_profiles`; mentre la correzione è in corso mostra lo scheletro.
Riferimento: [tasks.md#L88](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L88)

## Cosa è stato deciso

- **Stima** — livello complessivo e per abilità, presentati sempre come stima; il livello non è una certificazione ([PRD.md#L50](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L50), [PRD.md#L130](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L130)). Il testo dice sempre "stima" ([tasks.md#L89](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L89)).
- **Scala P** — cinque bande sulla scala interna 10–90, P1 Fondamenti … P5 Esperto; i confini sono una proposta da tarare ([PRD.md#L25](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L25), [PRD.md#L31](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L31)).
- **Abilità** — quattro barre: leggere codice, scrivere codice, debug, concetti ([PRD.md#L32](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L32)).
- **Percorso** — il test assegna il percorso P1→P2, P2→P3, … ([PRD.md#L34](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L34)); banda e percorso vanno in `user_profiles` ([tasks.md#L88](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L88)).
- **Nota del tutor** — fondo Violet Soft, bordo Tutor Violet, sempre con la parola "stima" o il nome del tutor ([DESIGN.md#L304](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L304), [DESIGN.md#L330](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L330)).
- **Badge di livello** — `P2` in mono maiuscolo su Cyan Mist; diventa verde solo per il livello ottenuto con l'esame ([DESIGN.md#L309](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L309)).
- **Azione** — un solo pulsante primario per vista: "Inizia il percorso" ([DESIGN.md#L327](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L327)).
- **Evento** — `placement_completed` alla fine del test ([PRD.md#L124](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L124)).
- **Stati** — B4 con caricamento e successo; lo scheletro compare solo dopo 300 ms senza dati ([screen-inventory.md#L24](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L24), [#L5](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L5)).

## Criteri di accettazione

- [ ] B4 mostra il livello sulla scala P, le barre per abilità, la nota del tutor e "Inizia il percorso".
- [ ] Banda e percorso scritti in `user_profiles` tramite `services`.
- [ ] Il testo dice sempre "stima".
- [ ] Scheletro durante la correzione (B4-loading).
- [ ] Evento `placement_completed` registrato.
- [ ] Come le tavole B4 e B4-loading, desktop e telefono; testi in inglese e italiano con next-intl.

## File probabilmente coinvolti

- `apps/web/app/[locale]/app/placement/result/`
- `packages/services/`

## Dipendenze

- Prima: **Port the IRT engine into an assessment package** (#15), **Build the placement run with closed and code items** (#16), **Port progress-policy and the path model** (#19), **Generate the PyLab theme from DESIGN.md and wire it into apps/web** (#8).
- Dopo: **Allow retaking the placement test** (#18), **Build the Path page and change-path dialog** (#21).

## Schermate coinvolte

Area B del canvas: B4 (risultato), B4-loading. [Canvas](https://claude.ai/artifact/AG7gU8PiBnAdwAEhJcR4iT), PNG in [docs/wireframes/png](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/png).

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti e test verdi (unit, e2e dal test d'ingresso al risultato).
- [ ] `spec-review` sul diff.
- [ ] Tavole del canvas approvate prima del codice (approvate il 14 dicembre 2026).
- [ ] i18n en/it completa, solo primitive del registry, nessun colore scritto a mano.

Stima: 3 punti (circa un giorno) · Fonti: PRD.md, DESIGN.md, screen-inventory.md, tasks.md
