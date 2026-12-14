Sprint 4 — Beta completa · priority: P2 · Epic Account · US-19. Dice a chi è in beta che l'accesso è gratuito e completo, senza pagine di pagamento; export e passkey si appoggiano su questa pagina.

**Cosa fare:** costruire F1 su `/app/account`: profilo, lingua, tema, passkey e badge beta "Gratuito, tutto incluso". Nessuna interfaccia di abbonamento finché il flag è spento.
Riferimento: [tasks.md#L243](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L243)

## Cosa è stato deciso

- **Prezzi nascosti** — nessuna pagina di prezzi, checkout o abbonamento in beta; ogni invitato ha un diritto gratuito "beta"; `PAYMENTS_PROVIDER=none` e UI di abbonamento dietro un flag spento ([PRD.md#L150](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L150)).
- **Non-goal** — niente pagine di prezzi, checkout o abbonamento in beta ([tasks.md#L268](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L268)).
- **Cosa vede la persona** — che il suo accesso è gratuito e fino a quando ([PRD.md#L72](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L72)).
- **Lingua** — inglese e italiano; la lingua dell'interfaccia è separata da quella dei contenuti ([PRD.md#L142](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L142)).
- **Tema** — chiaro e scuro alla pari ([DESIGN.md#L161](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/DESIGN.md#L161)).
- **Passkey** — elenco in F1 con aggiunta e rimozione ([tasks.md#L57](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L57)).
- **Contenuto di F1** — profilo, lingua, tema, passkey, accesso beta ([screen-inventory.md#L59](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L59)).
- **Componenti** — solo primitive del registry `@ui-agent` ([PRD.md#L141](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L141)).

## Criteri di accettazione

- [ ] F1 come la tavola, desktop e telefono: profilo, lingua, tema, passkey, badge "Gratuito, tutto incluso".
- [ ] Nessuna interfaccia di abbonamento con il flag spento.
- [ ] Nessuna route verso prezzi o checkout in beta (e2e).
- [ ] Testi in inglese e italiano con next-intl.

## File probabilmente coinvolti

- `apps/web/app/[locale]/app/account/`

## Dipendenze

- Prima: **Scaffold the monorepo from the Fluently template** (#5), **Generate the PyLab theme from DESIGN.md and wire it into apps/web** (#8).
- Dopo: **Build export and account deletion** (#37), **Add passkey enrolment and management** (#13) (l'elenco delle passkey vive in F1).

## Schermate coinvolte

Area F del canvas: F1 (account). [Canvas](https://claude.ai/artifact/AG7gU8PiBnAdwAEhJcR4iT), PNG in [docs/wireframes/png](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/png).

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti e test verdi (e2e senza route di pagamento).
- [ ] `spec-review` sul diff.
- [ ] Tavole del canvas approvate prima del codice (approvate il 14 dicembre 2026).
- [ ] i18n en/it completa, solo primitive del registry, nessun colore scritto a mano.

Stima: 2 punti (circa mezza giornata) · Fonti: PRD.md, DESIGN.md, screen-inventory.md, tasks.md
