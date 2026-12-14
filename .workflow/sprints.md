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

## Backlog

- #34 Draft exercises with the exercise agent (3)
