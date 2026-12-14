Sprint 4 — Beta completa · priority: P2 · Epic Access · US-2. Rende l'accesso più rapido per chi torna ogni giorno; il codice via email resta il percorso di base, quindi non blocca nessun'altra issue.

**Cosa fare:** proporre una passkey con il dialog A5 dopo il primo accesso e aggiungere in F1 l'elenco delle passkey con aggiunta e rimozione.
Riferimento: [tasks.md#L57](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L57)

## Cosa è stato deciso

- **Storia** — accedere con una passkey, senza dover ricordare niente ([PRD.md#L45](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L45)).
- **Accesso** — Better Auth senza password ([PRD.md#L139](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L139)); il pulsante passkey è già in A2 ([screen-inventory.md#L12](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L12)).
- **Proposta dopo il primo accesso** — dialog A5 ([screen-inventory.md#L15](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L15)).
- **Gestione** — elenco delle passkey in F1 con aggiungi e rimuovi ([tasks.md#L57](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L57), [screen-inventory.md#L59](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L59)).
- **"Più tardi"** — non chiede di nuovo nella stessa settimana ([tasks.md#L58](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L58)).
- **Sessione scaduta** — X6 vale anche per chi entra con la passkey ([screen-inventory.md#L80](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L80)).
- **Componenti** — solo primitive del registry `@ui-agent`; testi in inglese e italiano ([PRD.md#L141](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L141), [#L142](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L142)).

## Criteri di accettazione

- [ ] Registrare una passkey, accedere con la passkey, rimuoverla.
- [ ] "Più tardi" non chiede di nuovo nella stessa settimana.
- [ ] Tavole A5 e F1 (sezione passkey), desktop e telefono.

## File probabilmente coinvolti

- `apps/web/app/[locale]/app/account/`
- `packages/auth/`

## Dipendenze

- Prima: **Scaffold the monorepo from the Fluently template** (#5), **Build the beta landing, sign-in and code pages** (#12).
- Dopo: **Build the account page with beta access** (#38), che mostra le passkey in F1.

## Schermate coinvolte

Area A del canvas: A5 aggiungi passkey (e il pulsante in A2); area F: F1 sezione passkey. [Canvas](https://claude.ai/artifact/AG7gU8PiBnAdwAEhJcR4iT), PNG in [docs/wireframes/png](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/png).

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti e test verdi (unit, e2e registra e accedi).
- [ ] `spec-review` sul diff.
- [ ] Tavole del canvas approvate prima del codice (approvate il 14 dicembre 2026).
- [ ] i18n en/it completa, solo primitive del registry, nessun colore scritto a mano.

Stima: 2 punti (circa mezza giornata) · Fonti: tasks.md, PRD.md, screen-inventory.md
