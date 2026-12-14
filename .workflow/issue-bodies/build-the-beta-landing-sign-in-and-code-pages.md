Sprint 2 — Accesso e lezione · priority: P1 · Epic Access · US-1. È la porta d'ingresso della beta: senza queste pagine un collega invitato non entra e non arriva alla prima lezione.

**Cosa fare:** costruire la landing della beta (A1), l'accesso con email e pulsante passkey (A2), la pagina del codice a sei cifre con incolla, nuovo invio e tentativi rimasti (A3), e il dialog di sessione scaduta che tiene il codice non salvato (X6).
Riferimento: [tasks.md#L49](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L49)

## Cosa è stato deciso

- **Storia** — registrarsi con un codice via email, senza password, e iniziare in un minuto ([PRD.md#L44](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L44)).
- **Beta su invito** — registrazione solo su invito (`SIGNUP_MODE=invite`, `ADMIN_EMAILS`); la landing dice cos'è PyLab e che serve un invito ([PRD.md#L148](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L148), [screen-inventory.md#L11](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L11)).
- **Accesso** — Better Auth senza password ([PRD.md#L139](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L139)); A2 chiede l'email per il codice e mostra il pulsante passkey ([screen-inventory.md#L12](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L12)).
- **Codice** — sei cifre, con incolla, nuovo invio e tentativi rimasti ([tasks.md#L49](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L49)).
- **Sessione scaduta** — X6 fa rientrare senza perdere il codice scritto ([screen-inventory.md#L80](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L80)).
- **Niente prezzi** — nessuna pagina di prezzi, checkout o abbonamento visibile in beta ([PRD.md#L150](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L150)).
- **Stati** — A2 e A3 hanno caricamento ed errore ([screen-inventory.md#L12](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L12), [#L13](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L13)).
- **Lingue** — testi in inglese e italiano con next-intl; le tavole sono disegnate in italiano ([PRD.md#L142](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L142), [screen-inventory.md#L3](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L3)).
- **Componenti** — solo primitive del registry `@ui-agent`; un solo pulsante primario per vista ([PRD.md#L141](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L141), [DESIGN.md#L323](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L323)).

## Criteri di accettazione

- [ ] Tavole A1–A3 e X6, desktop e telefono.
- [ ] Il codice a sei cifre accetta l'incolla, permette un nuovo invio e mostra i tentativi rimasti.
- [ ] Errori come nelle tavole.
- [ ] Testi in inglese e italiano.
- [ ] Un e2e copre l'accesso con il codice.

## File probabilmente coinvolti

- `apps/web/app/[locale]/(public)/`
- `apps/web/app/[locale]/sign-in/`

## Dipendenze

- Prima: **Scaffold the monorepo from the Fluently template** (#5), **Generate the PyLab theme from DESIGN.md and wire it into apps/web** (#8).
- Dopo: **Add passkey enrolment and management** (#13).

## Schermate coinvolte

Area A del canvas: A1 landing, A2 accesso, A3 codice; area X: X6 sessione scaduta. [Canvas](https://claude.ai/artifact/AG7gU8PiBnAdwAEhJcR4iT), PNG in [docs/wireframes/png](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/png).

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti e test verdi (unit, e2e dell'accesso).
- [ ] `spec-review` sul diff.
- [ ] Tavole del canvas approvate prima del codice (approvate il 14 dicembre 2026).
- [ ] i18n en/it completa, solo primitive del registry, nessun colore scritto a mano.

Stima: 3 punti (circa un giorno) · Fonti: tasks.md, PRD.md, DESIGN.md, screen-inventory.md
