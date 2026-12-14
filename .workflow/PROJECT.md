# PyLab

## Overview

PyLab è un portale per l'apprendimento guidato di Python. Una persona fa un test d'ingresso gratuito, riceve un livello su una scala di competenza Python a cinque bande (P1–P5) e segue un percorso fatto di sessioni quotidiane di 10–15 minuti: esercizi di codice corretti eseguendo test in una sandbox, ripasso dilazionato di concetti e snippet, un tutor che spiega senza dare la soluzione, ed esami di passaggio con regole fisse scritte prima.

Il progetto riusa quasi tutta l'architettura di Fluently (l'app di Luca per imparare le lingue): monorepo, auth senza password, database con RLS, agenti con router dei modelli e tetti di spesa, abbonamenti dietro una porta, test, CI e deploy. Cambiano tre cose: la scala dei livelli, il modo di correggere (test in sandbox invece di un modello) e la voce, che esce dall'MVP.

## Audience

- Principianti italiani che vogliono imparare Python da zero con una guida strutturata e quotidiana.
- Chi conosce già un po' di Python e vuole sapere a che livello è e cosa gli manca per salire.
- In un secondo momento, classi e bootcamp (plugin organization di Better Auth, da valutare dopo l'MVP).

## Problem & current alternatives

Chi impara Python da solo alterna tutorial, video e piattaforme di esercizi senza sapere a che livello è né cosa studiare dopo. Le alternative:

- **Corsi video e tutorial**: spiegano ma non verificano; si guarda molto e si scrive poco codice.
- **Piattaforme di esercizi (kata, judge online)**: verificano il codice ma non costruiscono un percorso né spiegano gli errori in modo adatto al livello.
- **Chatbot generici**: danno la soluzione, quindi non insegnano; non misurano i progressi.

Nessuna delle tre combina misura del livello, percorso adattivo, correzione oggettiva e un tutor che guida senza risolvere, in italiano.

## Value proposition

- **Sai dove sei**: un test adattivo di circa 20 minuti dà un livello per area (leggere codice, scrivere codice, debug, concetti), presentato come stima.
- **Sai cosa fare oggi**: ogni giorno una sessione breve scelta dalle regole dei progressi sul tuo obiettivo più utile.
- **Correzione oggettiva e immediata**: il tuo codice gira contro test reali, nel browser per la pratica e in una sandbox chiusa per test ed esami.
- **Un tutor che non bara**: suggerimenti graduati e spiegazione dei traceback, mai la soluzione nei test e negli esami.
- **Livelli che valgono qualcosa**: esami di passaggio con regole fisse, test nascosti, nessun agente ammesso.

## Success criteria

- Un nuovo utente completa il test d'ingresso e la prima sessione in meno di 30 minuti dalla registrazione.
- Almeno il 40% di chi completa il test d'ingresso fa almeno 3 sessioni nella prima settimana.
- Ogni item della item bank ha una soluzione di riferimento che passa i suoi test, verificata a ogni PR.
- Il costo AI per utente attivo resta sotto una soglia fissata nel PRD (molto sotto Fluently, perché la correttezza la decidono i test).
- Nessun dato di un utente è leggibile da un altro (RLS verificata dai test).

## What exists already

Inventario fatto partendo dall'handoff tecnico di Fluently (14 dicembre 2026, repository `lukedj78/fluently` su main):

- **Si riusa così com'è**: monorepo turborepo + pnpm con `boundaries.json`, Biome, `contracts`, `config`, `db` (Neon UE + Drizzle, RLS con `withUser`, migrazioni additive), `auth` (Better Auth senza password, admin, inviti), `agent-kit` (router dei modelli, `AI_CALLS`, tetti), `billing` e `payments-mock`, `services`, `email-templates`, CI con soglie di coverage, runbook del deploy e smoke test.
- **Si adatta**: agenti (nomi e prompt), motore adattivo e item bank (livelli e tipi di item), esame (regole di superamento), prezzi e tetti per piano, contenuti del design system.
- **Nuovo**: pacchetto `sandbox` dietro una porta (Pyodide nel browser, sandbox server a rete chiusa), scala P1–P5, item di codice con test, componenti editor/output/traceback/diff nel kit `@ui-agent`, un DESIGN.md con identità propria.
- **Design system**: il registry `lukedj78/ui-agent` (ui-sdk, 56 componenti con nomi shadcn, bridge degli agenti).

Verdetto: **adapts**, si parte dal template di Fluently.

## Out of scope

- Voce in tempo reale (si valuta dopo l'MVP, eventualmente come "spiegami il tuo codice" o colloquio tecnico simulato).
- Stripe live e piano Vercel Pro finché non si decide di aprire ad altri utenti.
- Organizzazioni, classi e bootcamp.
- Linguaggi diversi da Python.
