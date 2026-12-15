# PyLab — screen inventory

Every screen of the beta, mapped to the PRD's user stories. States: `L` loading, `E` empty, `Er` error, `S` success, `—` none. Copy is drawn in Italian (the app ships English and Italian).

Drawn state boards: skeletons (`-loading`) for C1, C2, C6, D1, B4 the admin tables (I1, shared by I2–I4) and I5 (its own, with the four figures); the screens without a drawn board (B1, B2/B3, E1, E2, E3/E4, F1, G3) have a skeleton built from their own layout, block for block; empty states (`-empty`) for C1, C6, D1, I2, I3 (no search results), I4, I5. Skeletons mirror the page layout and appear only after 300 ms without data.

## A — Access

| ID | Screen | Route | Roles | Stories | States |
|---|---|---|---|---|---|
| A1 | Beta landing (what PyLab is, "you need an invite", sign in) | `/` | visitor | US-1 | — |
| A2 | Sign in (photo on the left, email for a code and passkey button on the right) | `/sign-in` | visitor | US-1, US-2 | L, Er |
| A3 | Six-digit code | `/sign-in/code` | visitor | US-1 | L, Er |
| A1b | "I have an invite" (paste link or code; same photo layout as A2) | `/invite` | visitor | US-3 | — |
| A4 | Invite landing (valid, expired, already used) | `/invite/[token]` | visitor | US-1, US-3 | Er, S |
| A5 | Add a passkey after first sign-in | `dialog` | user | US-2 | S |

## B — Placement test

| ID | Screen | Route | Roles | Stories | States |
|---|---|---|---|---|---|
| B1 | Test intro (20 minutes, four skills, it's an estimate) | `/app/placement` | user | US-4, US-6 | — |
| B2 | Closed item: concept quiz or "what does this print" | `/app/placement/run` | user | US-4 | L |
| B3 | Code item: write or fix code, hidden tests | `/app/placement/run` | user | US-4 | L, Er |
| B4 | Result: overall level and per-skill estimate, assigned path | `/app/placement/result` | user | US-5, US-6 | L, S |

## C — Today and the lesson

Linear flow: Today → concept → 3 exercises → check → done. Variant A, tutor in a slide-in drawer.

| ID | Screen | Route | Roles | Stories | States |
|---|---|---|---|---|---|
| C1 | Today: "Continue the lesson" card, module bar, current module map, week (P5 completed: the exam card says the scale is complete) | `/app` | user | US-7, US-11, US-13 | L, E |
| C2 | Lesson: concept (runnable example), exercises (outline, instruction, editor, feedback, tests), check | `/app/lesson/[id]` | user | US-7, US-8 | L, Er, S |
| C3 | Error explained in plain words, raw traceback collapsed | `panel` | user | US-9 | Er |
| C4 | Tutor drawer: graded hints (1–3), free questions, solution after the third hint | `drawer` | user | US-10 | — |
| C5 | Lesson completed: one thing to remember, next or stop | `/app/lesson/[id]/done` | user | US-12 | S |
| C6 | Quick review, one card at a time | `/app/review` | user | US-11 | L, E, S |

## D — Path

| ID | Screen | Route | Roles | Stories | States |
|---|---|---|---|---|---|
| D1 | Path P2→P3: objectives with status, concepts, readiness (P5 completed: the exam row reads "Passed: you completed P5") | `/app/path` | user | US-7, US-13 | L, E |
| D2 | Change path (confirmation) | `dialog` | user | US-7 | — |

## E — Level exam

| ID | Screen | Route | Roles | Stories | States |
|---|---|---|---|---|---|
| E1 | Exam intro: fixed rules, parts, no paste, no tutor | `/app/exam` | user | US-13, US-14 | — |
| E2 | Exam in progress (part, timer, editor without tutor) | `/app/exam/run` | user | US-14 | L, Er |
| E3 | Exam passed: new level earned (P5 variant: "You completed P5", no next level or path) | `/app/exam/result` | user | US-14 | S |
| E4 | Exam not passed: what's missing, retry date, path updated | `/app/exam/result` | user | US-15 | — |

## F — Account

| ID | Screen | Route | Roles | Stories | States |
|---|---|---|---|---|---|
| F1 | Account: profile, language, theme, passkeys, beta access | `/app/account` | user | US-2, US-19 | — |
| F2 | Export data / delete account (confirmation) | `dialog` | user | US-18 | L, S |

## I — Admin and authoring

| ID | Screen | Route | Roles | Stories | States |
|---|---|---|---|---|---|
| I1 | Users (role, status, sessions) | `/app/admin/users` | admin | US-3 | L, E |
| I2 | Invites (create single-use invite, list) | `/app/admin/invites` | admin | US-3 | E, S |
| I3 | Item bank and test console (run reference solution against tests) | `/app/admin/items` | admin, author, editor | US-16 | L, E, Er |
| I4 | AI spend by day and function, with the AI cost target per active user (field for admins, amber badge when the cost per user reaches it) | `/app/admin/spend` | admin | US-17 | L, E |
| I5 | Metrics: activation funnel by registration month (invited, registered, placement test, activated, D7, D30), median time to the first session, exams of the month by band, AI cost per active user against the target | `/app/admin/metrics` | admin | US-17 | L, E |

## X — Edges

| ID | Screen | Route | Roles | Stories | States |
|---|---|---|---|---|---|
| X1 | Not found | `/[...]` | visitor, user | US-1 | — |
| X2 | Server error (500), work kept, retry | `error` | visitor, user | US-1 | Er |
| X3 | Maintenance window | `/maintenance` | visitor, user | US-1 | — |
| X4 | Offline banner in the lesson (Python keeps running, saves later) | `banner` | user | US-8 | Er |
| X5 | Access denied (403) for non-admins | `forbidden` | user | US-3 | Er |
| X6 | Session expired, sign in again without losing code | `dialog` | user | US-1, US-2 | Er |
| X7 | Python can't start in this browser, fall back to the server sandbox | `panel` | user | US-8 | Er |

## G — Milestones and motion (approved, PRD Decisions 6)

| ID | Screen | Route | Roles | Stories | States |
|---|---|---|---|---|---|
| G1 | Today with the level trail, weekly history and milestones card | `/app` | user | US-7, US-20 | — |
| G2 | Exercise solved: ticks, progress fill, milestone toast | `/app/lesson/[id]` | user | US-8, US-20 | S |
| G3 | Milestones tab on the Path page (12 milestones, 13-week history) | `/app/path` | user | US-20 | — |
| G4 | Module completed: what you can do now, new milestone, next module | `/app/lesson/[id]/done` | user | US-12, US-20 | S |
| G5 | Motion rules, toast states and cost | spec | — | US-20 | — |
