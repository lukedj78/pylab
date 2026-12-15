# PyLab — Sprint plan

Cadenza 2 settimane, capacità 40 punti (scelta di Luca, 14 dicembre 2026). Milestone su GitHub, una per sprint, nominata dall'obiettivo.

## Sprint 1 — Fondamenta

2026-12-14 → 2026-12-25 · 40/40 punti

Il monorepo, la sandbox, il curriculum P1, il tema, l'editor e l'agente sono pronti, e l'infrastruttura (Vercel in fra1, Neon UE, Better Auth) è online: si può costruire qualunque schermata e provarla su una preview.

- #5 Scaffold the monorepo from the Fluently template (8)
- #6 Add the sandbox package with Pyodide and Vercel Sandbox runners (8)
- #7 Write the P1 curriculum and the first item lot (8)
- #8 Generate the PyLab theme from DESIGN.md and wire it into apps/web (3)
- #9 Add the /dev design-system showcase route (3)
- #10 Build the code-editor kit components (5)
- #11 Bootstrap the eve agent with the authority table (3)
- #43 Provision Vercel, Neon EU and the app environment (2) — anticipata dallo Sprint 3 (scelta di Luca, 14 dicembre 2026)

## Sprint 2 — Accesso e lezione

2026-12-28 → 2027-01-08 · 36/40 punti

Un collega invitato entra con il codice via email e fa una lezione completa con test, errori spiegati e tutor.

- #12 Build the beta landing, sign-in and code pages (3)
- #14 Build the invite flow and the admin users and invites pages (5)
- #19 Port progress-policy and the path model (5)
- #20 Build the Today page (3)
- #22 Build the lesson flow (8)
- #23 Store code submissions with derived verdicts (2)
- #24 Explain tracebacks in plain words (3)
- #25 Build the tutor drawer with graded hints (5)
- #32 Run every item's reference solution in CI (2)

## Sprint 3 — Test d'ingresso, esame e beta online

2027-01-11 → 2027-01-22 · 38/40 punti

La beta si apre agli invitati: test d'ingresso adattivo, esame di livello con regole fisse, smoke test in produzione.

- #15 Port the IRT engine into an assessment package (5)
- #16 Build the placement run with closed and code items (5)
- #17 Build the placement result and path assignment (3)
- #29 Implement the exam rules as pure functions (3)
- #30 Build the exam run and results (5)
- #40 Open the beta: domain, invite-only check and production smoke test (1)
- #69 Add milestone rules and the learner_milestones table (5) — gamification sobria (PRD Decisions 6, scelta di Luca, 14 dicembre 2026)
- #70 Add completion motion and the milestone toast (3)
- #71 Draw the level trail and week history on Today (3)
- #72 Build the milestones page (3)
- #73 Build the module-completed screen (2)

## Sprint 4 — Beta completa

2027-01-25 → 2027-02-05 · 40/40 punti

Ripasso, percorso, account, admin e contenuti P2: la beta ha tutto quello che il PRD promette.

- #13 Add passkey enrolment and management (2)
- #21 Build the Path page and change-path dialog (3)
- #26 Add FSRS review and the review page (5)
- #27 Build the lesson-completed screen (2)
- #28 Compute exam readiness on the path (2)
- #31 Build the not-passed result and path update (3)
- #33 Build the item bank and test console (3)
- #35 Write the P2 curriculum and item lot (8)
- #36 Build the AI spend page (3)
- #37 Build export and account deletion (3)
- #38 Build the account page with beta access (2)
- #39 Build the system pages (2)
- #18 Allow retaking the placement test (2)

## Sprint 5 — Beta ai colleghi e livello P3

2027-02-08 → 2027-02-19 · 32/40 punti pianificati, 29 chiuse (8 lasciati alle issue dello Sprint 4 che non chiudono in tempo)

Piano scritto a posteriori: tutte le issue della milestone 5 sono chiuse tranne #34. La beta si apre ai colleghi: chi finisce P2 può fare l'esame e passare a P3, che ha lezioni ed esame; Luca vede attivazione, ritorno e costo per utente.

- #145 Write the P2 level exam with three versions (5) — Opus 5.5 · high
- #146 Write the P3 curriculum and item lot (8) — Sonnet 5.5 · high
- #147 Write the P3 level exam with three versions (5) — Opus 5.5 · high
- #148 Measure activation and retention on an admin page (5) — Sonnet 5.5 · medium
- #153 Let the admin set the AI cost target per active user (2) — Sonnet 5.5 · high — scelta di Luca, 14 dicembre 2026
- #149 Record the agent's chat and review calls in the spend ledger (2) — Sonnet 5.5 · medium — seguito di #126
- #150 Open the beta to colleagues: own domain and Resend sender (2) — Sonnet 5.5 · high — dipende da Luca, non blocca lo sprint
- #34 Draft exercises with the exercise agent (3) — Opus 5.5 · high — dal backlog — **non entrata**, torna nel backlog

Ordine e dipendenze:

1. Subito, in parallelo: #145 e #146 (entrambe dopo #116), #153, #148 (prima la tavola I5, poi il codice; la soglia di costo arriva da #153), #149, #34.
2. #147 dopo #146 e #145.
3. #150 quando Luca indica il sottodominio, meglio dopo #145 e #148: i colleghi trovano l'esame P2 e le misure partono dal primo giorno. Se non arriva entro lo sprint passa al successivo, senza bloccare nient'altro.
4. Chiusura: audit indipendente (Opus 5.5 · xhigh) su PRD, criteri delle issue, tavole, app online e test. Lo sprint si chiude solo con audit verde.

Dallo Sprint 4: al momento del planning sono aperte #18, #27, #28, #31, #39, #106, #116 e #139, quasi tutte con una PR. Quelle che non chiudono con l'audit dello Sprint 4 passano qui, negli 8 punti lasciati liberi. #116 blocca #145 e #146.

Decisioni di Luca (14 dicembre 2026): #150 userà un sottodominio di un dominio che ha già, più avanti; la soglia di costo AI per utente attivo si imposta dall'admin, con 1 dollaro al mese come valore iniziale (#153).

Dopo lo Sprint 5, non ancora pianificati: curriculum P4 con progetto finale e rubrica dell'assessor (`code_review`), poi P5; taratura di bande, soglie d'esame e limiti della sandbox con i dati della beta; nomi dei traguardi dopo i primi utenti; prezzi quando si apre al pubblico.

## Sprint 6 — Scala completa: P4 e P5

2027-02-22 → 2027-03-05 · 40/40 punti

La scala P1–P5 è completa: chi supera P3 trova lezioni ed esame P4, poi P5; gli esami P4 e P5 hanno un progetto finale corretto dai test e dalla rubrica dell'assessor.

- #163 Run async and threaded code in the server sandbox (2) — Opus 5.5 · high
- #164 Grade the final project with the assessor's rubric (5) — Opus 5.5 · high
- #165 Write the P4 curriculum and item lot (8) — Sonnet 5.5 · high
- #166 Add the final project to the P4–P5 exam run and results (5) — Opus 5.5 · high
- #167 Write the P4 level exam with three versions and final projects (5) — Opus 5.5 · high
- #168 Add the P5 path that closes the scale (2) — Sonnet 5.5 · high
- #169 Write the P5 curriculum and item lot (8) — Sonnet 5.5 · high
- #170 Write the P5 level exam with three versions and final projects (5) — Opus 5.5 · high

Ordine e dipendenze:

1. Subito, in parallelo: #163, #164 e #168.
2. #165 dopo #163 (le lezioni async) e #146. #166 dopo #164: prima le tavole del progetto finale (E1, E2, E3, E4), poi il codice.
3. #167 dopo #165, #166 e #147. #169 dopo #165, #163 e #168.
4. #170 dopo #169 e #167.
5. Chiusura: audit indipendente (Opus 5.5 · xhigh) su PRD, criteri delle issue, tavole, app online e test. Lo sprint si chiude solo con audit verde.

Dallo Sprint 5: lo sprint è pieno. Se dallo Sprint 5 passa qui qualcosa (#150 se il sottodominio non arriva, #34 se Luca la conferma), #170 slitta allo Sprint 7. #146 e #147 devono chiudere prima di #165 e #167.

Perché #163 viene prima dei curriculum: provato il 15 dicembre 2026 con Pyodide 314.0.8, `asyncio.run` non parte senza lo stack switching di WebAssembly e i thread non partono mai. Gli esercizi async (P4) e di concorrenza (P5) girano quindi sulla sandbox server, anche in pratica.

Proposte scritte nelle issue, da confermare con l'audit e senza bloccare lo sprint: rubrica di cinque criteri con almeno 4 su 5 (#164); 40 minuti per il progetto finale (#166); un percorso P5 che completa la scala, senza banda P6 (#168); packaging in un solo file e prestazioni senza cronometro (#169).

## Sprint 7 — Il ramo AI si apre

2027-03-08 → 2027-03-19 · 38/40 punti

Chi supera l'esame P3 vede aprirsi il ramo «Python per l'AI» (PRD Decisions 8, US-21): la schermata d'apertura, la mappa a due binari in Percorso, la carta «Continua AI» su Oggi e il modulo A1 sui dati. Ogni studente sceglie nome e avatar al primo accesso (tavole K1–K3). Epic #225, tavole N1–N4.

- #226 Python for AI: curriculum objectives and module structure (3) — Sonnet 5.5 · high
- #227 Python for AI: unlock rule and progress model (5) — Opus 5.5 · high
- #231 Simulated model for AI exercises (5) — Opus 5.5 · high
- #236 Admin setting for the AI project cap (2) — Sonnet 5.5 · high
- #237 Python for AI: measurement events (2) — Sonnet 5.5 · medium
- #228 Path page: branch graph for the AI track (3) — Sonnet 5.5 · medium
- #229 Today: compact 'Continue AI' card (2) — Sonnet 5.5 · low
- #230 Python for AI: opening screen after the P3 exam (3) — Sonnet 5.5 · medium
- #232 Python for AI: A1 Data lessons and exercises (8) — Sonnet 5.5 · high
- #195 Let learners pick a name and an avatar after first sign-in (5) — Sonnet 5.5 · high — tavole K1–K3

Ordine e dipendenze:

1. Subito, in parallelo: #231, #236 e #195, che non dipende dal ramo; #226 appena entra #207 (il curriculum letto dal database, PR aperta).
2. #227 dopo #226. Poi, in parallelo: #237, #229, #228 (dopo #247, di cui riusa il grafo della home) e #232 (i contenuti dopo #226, l'e2e dopo #227 e #237).
3. #230 dopo #227, #228, #236 e #237.
4. Chiusura: audit indipendente (Opus 5.5 · xhigh) su PRD, criteri delle issue, tavole, app online e test. Lo sprint si chiude solo con audit verde.

Dallo Sprint 6: al momento del planning sono aperte #167 e #170, entrambe con una PR in review. Se non chiudono con l'audit dello Sprint 6 passano qui e #195 slitta allo Sprint 8. Fuori sprint, lo Sprint 7 aspetta due PR già aperte: #207 (PR #239) prima di #226 e #247 (la home, PR #248) prima di #228.

Perché solo A1: A1 non usa il modello simulato, quindi il ramo si apre con lezioni vere mentre #231 prepara A2–A4. Finché A2–A5 non hanno lezioni, Percorso li mostra «in preparazione» (#228).

Proposte scritte nelle issue, da confermare con l'audit e senza bloccare lo sprint: conta come «P3 superato» anche un esame superato di banda più alta, mentre la sola stima del test d'ingresso non basta (#227); interfaccia di `pylab_ai` con risposte registrate nella parte pubblica dell'esercizio (#231); tetto tra 0,10 e 10 €, con un solo tasso di cambio verso il ledger in dollari (#236); negli esercizi AI solo libreria standard, nessun pacchetto Pyodide in più (#226, #232); avatar da un set fisso, nessun caricamento di immagini (#195).

## Sprint 8 — Ramo AI completo e nuova admin

2027-03-22 → 2027-04-02 · 39/40 punti

Il ramo AI è completo: A2–A5 con il modello simulato, poi l'esame AI con un progetto finale su un modello vero, entro il tetto per tentativo (US-22). L'admin ha la nuova barra laterale, gli utenti e gli inviti delle tavole J (epic #194).

- #233 Python for AI: A2 and A3 lessons (8) — Sonnet 5.5 · high
- #234 Python for AI: A4 and A5 lessons (8) — Sonnet 5.5 · high
- #235 Python for AI: exam and final project with a real model, capped per attempt (8) — Opus 5.5 · high
- #249 Write the AI exam with three versions and final projects (5) — Opus 5.5 · high
- #250 Admin shell: sidebar, phone drawer and breadcrumb (3) — Sonnet 5.5 · medium — assorbe la PR #196
- #251 Admin users list and user page with role, status and sessions (5) — Opus 5.5 · high
- #252 Admin invites in the new layout, with Copy link on pending invites (2) — Sonnet 5.5 · low — chiude #216

Ordine e dipendenze:

1. Subito, in parallelo: #233, #235 e #250.
2. #234 dopo #233. #251 e #252 dopo #250; #251 anche dopo #195.
3. #249 modulo per modulo: item chiusi, scrittura e bug di A1–A3 appena entra #233, quelli di A4 dopo #234, i progetti dopo #235. Così la catena dei contenuti (#233, #234, #249, 21 punti) non aspetta tutta in fila.
4. Chiusura: audit indipendente (Opus 5.5 · xhigh) su PRD, criteri delle issue, tavole, app online e test. Lo sprint si chiude solo con audit verde.

Dallo Sprint 7: se passa qui qualcosa, il ramo AI ha la precedenza e slittano allo Sprint 9 prima #252, poi #251.

Perché #235 va su Opus: è l'unico punto del ramo che spende e che apre la rete della sandbox. Proposta nell'issue: la sandbox raggiunge solo un endpoint di PyLab con un token per tentativo, la chiave del fornitore resta sul server e ogni chiamata prenota il suo costo massimo, così la spesa non supera mai il tetto. È un'eccezione alla rete deny-all di PRD Decisions 2: va confermata, e scritta nel PRD, prima del codice.

Altre proposte nelle issue: esame AI con la struttura di P5, cioè 6 «cosa stampa», 6 concetti, 3 esercizi, 2 bug e un progetto (#249); email sempre obbligatoria negli inviti come in #215, anche se la tavola J6 la mostra facoltativa (#252).

## Backlog

Pronte, candidate allo Sprint 9 (tavole J approvate):

- #253 Admin overview with to-do, indicators and charts (5) — Sonnet 5.5 · medium — dopo #250 e #208
- #254 Admin exercises list with the test console in the new layout (3) — Sonnet 5.5 · medium — dopo #250 e #209

Fuori dagli sprint, il piano «Contenuti nel database e correzione sul server» approvato da Luca il 15 dicembre 2026: #205 e #207 con la PR aperta, poi #208, #209 e #210 in quest'ordine. Di questo piano lo Sprint 7 aspetta solo #207 (oltre a #247 per #228); #253 e #254 aspettano #208 e #209. Dopo #207 si possono fare anche #223 (link alla documentazione ufficiale in ogni lezione) e #183 (redirect a fine test d'ingresso).

- #34 Draft exercises with the exercise agent (3) — pianificata nello Sprint 5, non realizzata; da rivedere dopo #209, che porta la chiave per gli autori.

Non ancora issue, aspettano dati o una decisione di Luca:

- Taratura di bande, soglie d'esame e limiti della sandbox con i dati della beta.
- Prezzi e piani quando si apre al pubblico.
- Nomi dei traguardi dopo i primi utenti.
- Modello e fornitore del progetto finale AI (PRD, Open questions): #235 propone Haiku a sforzo basso.
