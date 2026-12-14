Sprint 2 — Accesso e lezione · priority: P1 · Epic Access · US-3. In beta si entra solo su invito: senza questo flusso nessun collega può registrarsi, e l'admin non controlla chi entra né quanto costa.

**Cosa fare:** costruire la landing dell'invito (A4: valido, scaduto, già usato), le pagine admin Utenti (I1: ruolo, stato) e Inviti (I2: link monouso valido 14 giorni), e l'accesso negato X5 per chi non è admin.
Riferimento: [tasks.md#L65](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L65)

## Cosa è stato deciso

- **Storia** — l'admin invita chi entra in beta, così controlla chi entra e quanto costa ([PRD.md#L46](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L46)).
- **Beta su invito** — registrazione solo su invito, `SIGNUP_MODE=invite`, `ADMIN_EMAILS` ([PRD.md#L148](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L148)).
- **Invito** — link monouso, valido 14 giorni ([tasks.md#L65](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/tasks.md#L65)); A4 copre valido, scaduto e già usato ([screen-inventory.md#L14](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L14)).
- **Diritto beta** — chi entra con un invito riceve subito un accesso gratuito che sblocca tutto ([PRD.md#L150](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L150)).
- **Ruoli** — plugin admin di Better Auth, ruolo nuovo `author` ([PRD.md#L139](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L139)).
- **Utenti** — I1 con ruolo, stato e sessioni ([screen-inventory.md#L66](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L66)); I2 per creare inviti e vederne l'elenco ([#L67](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L67)).
- **Accesso negato** — X5 (403) per chi non è admin ([screen-inventory.md#L79](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L79)).
- **Stati** — skeleton delle tabelle admin (I1, condiviso da I2–I4), stato vuoto per I2; skeleton solo dopo 300 ms ([screen-inventory.md#L5](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/screen-inventory.md#L5)).
- **Dominio** — le scritture passano da `services`, l'unica porta del dominio ([PRD.md#L137](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/.workflow/PRD.md#L137)).

## Criteri di accettazione

- [ ] Un invito funziona una sola volta.
- [ ] Link scaduti e già usati mostrano l'errore di A4.
- [ ] Chi non è admin vede X5.
- [ ] Stati vuoti e skeleton come nelle tavole.
- [ ] Testi in inglese e italiano.

## File probabilmente coinvolti

- `apps/web/app/[locale]/invite/`
- `apps/web/app/[locale]/app/admin/{users,invites}/`
- `packages/services/`

## Dipendenze

- Prima: **Scaffold the monorepo from the Fluently template** (#5), **Generate the PyLab theme from DESIGN.md and wire it into apps/web** (#8).
- Dopo: **Build the item bank and test console** (#33), **Build the AI spend page** (#36), **Deploy the beta on Vercel fra1 with runbook and smoke test** (#40).

## Schermate coinvolte

Area A del canvas: A4 invito; area I: I1 (con I1-loading), I2 (con I2-empty); area X: X5 accesso negato. [Canvas](https://claude.ai/artifact/AG7gU8PiBnAdwAEhJcR4iT), PNG in [docs/wireframes/png](https://github.com/lukedj78/pylab/blob/1a332e72ea4f4023d9c89ef9e1ce9359501fe61e/docs/wireframes/png).

## Fatto per la verifica

- [ ] Criteri di accettazione soddisfatti e test verdi (unit, e2e dell'invito).
- [ ] `spec-review` sul diff.
- [ ] Tavole del canvas approvate prima del codice (approvate il 14 dicembre 2026).
- [ ] i18n en/it completa, solo primitive del registry, nessun colore scritto a mano.

Stima: 5 punti (circa due giorni) · Fonti: tasks.md, PRD.md, screen-inventory.md
