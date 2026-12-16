---
version: alpha
name: PyLab
description: Daylight lab bench. A quiet slate-and-white workspace where the code editor is the hero, one electric cyan means "run", and green is earned only when the tests pass.
colors:
  page: "#f1f5f9"
  background: "#ffffff"
  card: "#ffffff"
  popover: "#ffffff"
  foreground: "#1d293d"
  muted-foreground: "#45556c"
  subtle-foreground: "#62748e"
  link: "#0069a8"
  icon: "#45556c"
  border: "#62748e"
  border-muted: "#e2e8f0"
  halo: "#e2e8f0"
  ring: "#0084d1"
  brand: "#00bcff"
  brand-foreground: "#0f172a"
  brand-soft: "#dff4ff"
  primary: "#00bcff"
  primary-foreground: "#0f172a"
  success: "#008236"
  success-foreground: "#ffffff"
  success-soft: "#f0fdf4"
  destructive: "#c70036"
  destructive-foreground: "#ffffff"
  destructive-soft: "#ffe4e6"
  warning: "#a65f00"
  warning-foreground: "#ffffff"
  warning-soft: "#fffbeb"
  info: "#0069a8"
  info-foreground: "#ffffff"
  info-soft: "#dff2fe"
  violet: "#7008e7"
  violet-foreground: "#ffffff"
  violet-soft: "#ede9fe"
  dark-page: "#020618"
  dark-background: "#0f172a"
  dark-card: "#1d293d"
  dark-popover: "#1d293d"
  dark-foreground: "#f1f5f9"
  dark-muted-foreground: "#cad5e2"
  dark-subtle-foreground: "#90a1b9"
  dark-link: "#74d4ff"
  dark-icon: "#cad5e2"
  dark-border: "#62748e"
  dark-border-muted: "#314158"
  dark-halo: "#314158"
  dark-ring: "#00bcff"
  dark-brand: "#00bcff"
  dark-brand-foreground: "#0f172a"
  dark-brand-soft: "#052f4a"
  dark-primary: "#00bcff"
  dark-primary-foreground: "#0f172a"
  dark-success: "#05df72"
  dark-success-foreground: "#0f172a"
  dark-success-soft: "#032e15"
  dark-destructive: "#ff637e"
  dark-destructive-foreground: "#0f172a"
  dark-destructive-soft: "#4d0218"
  dark-warning: "#fdc700"
  dark-warning-foreground: "#0f172a"
  dark-warning-soft: "#432004"
  dark-info: "#74d4ff"
  dark-info-foreground: "#0f172a"
  dark-info-soft: "#052f4a"
  dark-violet: "#c4b4ff"
  dark-violet-foreground: "#0f172a"
  dark-violet-soft: "#2f0d68"
typography:
  display:
    fontFamily: IBM Plex Sans
    fontSize: 60px
    fontWeight: 700
    lineHeight: 1.11
    letterSpacing: -1.5px
  heading-lg:
    fontFamily: IBM Plex Sans
    fontSize: 48px
    fontWeight: 700
    lineHeight: 1.14
    letterSpacing: -1.2px
  heading:
    fontFamily: IBM Plex Sans
    fontSize: 36px
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: -0.9px
  heading-sm:
    fontFamily: IBM Plex Sans
    fontSize: 24px
    fontWeight: 700
    lineHeight: 1.33
    letterSpacing: -0.6px
  subheading:
    fontFamily: IBM Plex Sans
    fontSize: 18px
    fontWeight: 700
    lineHeight: 1.56
    letterSpacing: -0.45px
  body:
    fontFamily: IBM Plex Sans
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: -0.4px
  label:
    fontFamily: IBM Plex Sans
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1.43
    letterSpacing: -0.35px
  caption:
    fontFamily: IBM Plex Sans
    fontSize: 12px
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 0px
  eyebrow:
    fontFamily: JetBrains Mono
    fontSize: 11px
    fontWeight: 500
    lineHeight: 1.45
    letterSpacing: 1.1px
  mono:
    fontFamily: JetBrains Mono
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: 0px
rounded:
  pill: 8px
  input: 8px
  card: 12px
  feature: 16px
  sm: 6px
  check: 4px
  day: 8px
spacing:
  base: 8px
  card-padding: 24px
  card-padding-sm: 16px
  item-height: 36px
  item-padding: 8px
components:
  button:
    height: 40px
  button-sm:
    height: 32px
  button-lg:
    height: 48px
---

# PyLab — Style Reference
> Daylight lab bench.

A quiet slate-and-white workspace where the code editor is the hero, one electric cyan means "run", and green is earned only when the tests pass.

**Theme:** light and dark, equal

Starting reference: the "daylight IDE" style on Refero Styles (Val Town). Taken from it: the near-white canvas, the cool slate neutrals, the humanist sans plus monospace pairing, flat hairline surfaces, and the rule that colour only appears where state changes. Not taken: brand, logo, copy, illustrations or proprietary fonts (iA Writer Mono is replaced by JetBrains Mono).

PyLab is a daylight lab bench for learning Python: a white work surface on a pale slate page, structured by hairline borders instead of shadows. Typography carries the identity: IBM Plex Sans for everything people read, JetBrains Mono for everything the computer reads (code, output, file names, test names) and for small uppercase eyebrows. Colour is rationed like a cursor. Cyan is the run button and nothing else that fills; green belongs to passing tests and earned progress; red belongs to failing tests and tracebacks; violet marks what the tutor agent says. Everything else stays slate. The expressive moments of the product are few and all earned: the instant all tests turn green (the run button's cyan hands over to a green "all tests passed" bar, rows ticking one after the other), a finished lesson, a new milestone (a quiet toast) and a finished module. Each one is a short, flat, slate-and-green motion of at most 300 ms; nothing else celebrates.

## Tokens — Colors

| Name | Value | Token | Role |
|------|-------|-------|------|
| Run Cyan | `#00bcff` | `--brand`, `--primary` | The run button and the single primary action per view. Text on it is Night Ink, never white (white fails contrast). On the phone bottom bar the current tab keeps a cyan top line and a Cyan Mist fill with Night Ink label and icon: cyan text on white fails contrast, so this deliberately differs from boards C1/C6/D1-phone |
| Night Ink | `#0f172a` | `--brand-foreground` | Text and icons on Run Cyan; the dark canvas in dark mode |
| Cyan Mist | `#dff4ff` | `--brand-soft` | Selected lesson, current step, focused editor gutter |
| Graphite | `#1d293d` | `--foreground` | Primary text, headings, icons at full strength |
| Slate | `#45556c` | `--muted-foreground`, `--icon` | Secondary text, helper copy, default icons |
| Iron | `#62748e` | `--subtle-foreground`, `--border` | Placeholders, metadata, control edges (4.7:1) |
| Porcelain | `#e2e8f0` | `--border-muted`, `--halo` | Hairline dividers, card and popup borders |
| Page Slate | `#f1f5f9` | `--page` | The page behind cards and the editor |
| White | `#ffffff` | `--background`, `--card` | Work surfaces: editor, cards, dialogs |
| Deep Link | `#0069a8` | `--link`, `--info` | Links and neutral information |
| Pass Green | `#008236` | `--success` | Passing tests, completed objectives, earned level. Never decorative |
| Pass Wash | `#f0fdf4` | `--success-soft` | Background of the "all tests passed" bar and of a passed test row |
| Fail Red | `#c70036` | `--destructive` | Failing tests, traceback header, destructive actions |
| Fail Wash | `#ffe4e6` | `--destructive-soft` | Background of a failed test row and of the traceback panel header |
| Hint Amber | `#a65f00` | `--warning` | Time or quota near its limit, a hint that costs the exercise its "solved" mark |
| Tutor Violet | `#7008e7` | `--violet` | Anything written by an agent: tutor messages, hints, estimates. Always with the word "estimate" or the tutor's name |

Dark mode mirrors every role (frontmatter keys prefixed `dark-`): Night Ink canvas, `#1d293d` cards, the same Run Cyan, a brighter Pass Green `#05df72` and Fail Red `#ff637e`. Every text colour reaches 4.5:1 on its canvas and on its own soft tint, in both modes.

## Tokens — Typography

### IBM Plex Sans — everything people read · `--font-sans`, `--font-display`
- **Substitute:** Inter, system-ui
- **Weights:** 400 (body), 500 (labels, controls), 700 (headings, numbers)
- **Sizes:** 12, 14, 16, 18, 24, 36, 48, 60
- **Letter spacing:** -0.025em on body and headings, tightening with size
- **Role:** Lesson text, instructions, headings, buttons, navigation. Weight 700 is for headings and for the level number (P1–P5); nothing else is bold.

### JetBrains Mono — everything the computer reads · `--font-mono`, `--font-eyebrow`
- **Substitute:** IBM Plex Mono, ui-monospace
- **Weights:** 400, 500 (keywords in the editor, test names)
- **Sizes:** 11 (eyebrows), 13, 14 (editor and output), 16
- **Role:** The code editor, program output, tracebacks, test names, file names, inline `code`, and the small uppercase eyebrows above sections (`EXERCISE 3 OF 5`, `P2 · FUNCTIONS`), tracked +0.1em.

### Type Scale

| Role | Family | Weight | Size | Line Height | Letter Spacing | Token |
|------|--------|--------|------|-------------|----------------|-------|
| eyebrow | JetBrains Mono | 500 | 11px | 1.45 | 1.1px | `--eyebrow-size` |
| caption | IBM Plex Sans | 400 | 12px | 1.5 | 0 | `--text-caption` |
| label | IBM Plex Sans | 500 | 14px | 1.43 | -0.35px | `--text-sm` |
| code | JetBrains Mono | 400 | 14px | 1.6 | 0 | `--font-mono` |
| body | IBM Plex Sans | 400 | 16px | 1.5 | -0.4px | `--text-body` |
| subheading | IBM Plex Sans | 700 | 18px | 1.56 | -0.45px | `--text-subheading` |
| heading-sm | IBM Plex Sans | 700 | 24px | 1.33 | -0.6px | `--text-heading-sm` |
| heading | IBM Plex Sans | 700 | 36px | 1.25 | -0.9px | `--text-heading` |
| heading-lg | IBM Plex Sans | 700 | 48px | 1.14 | -1.2px | `--text-heading-lg` |
| display | IBM Plex Sans | 700 | 60px | 1.11 | -1.5px | `--text-display` |

## Tokens — Spacing & Shapes

**Base unit:** 8px

**Density:** comfortable in lessons, compact in the editor (item height 36px)

### Spacing Scale

| Name | Value |
|------|-------|
| 4 | 4px |
| 8 | 8px |
| 16 | 16px |
| 24 | 24px |
| 32 | 32px |
| 48 | 48px |
| 64 | 64px |
| 96 | 96px |

### Border Radius

| Element | Value |
|---------|-------|
| buttons, inputs | 8px |
| cards, code editor, output panel | 12px |
| large cards, drawers | 16px |
| chips, menu items | 6px |
| checkboxes, badges | 4px |

### Shadows

Flat by default: surfaces are separated by Porcelain hairlines. One shadow exists, `0 20px 25px -5px rgba(15,23,42,0.10)`, used only for popups and for the code editor on the marketing page.

### Layout

- **App shell:** sidebar with the path and objectives, main area with the exercise.
- **Exercise view:** instructions left (max 640px of text), editor and output right; on phone they stack: instructions, editor, run bar, output.
- **Page max-width:** 1200px; section gap 64–96px on public pages, 24–32px in the app.

## Components

### Run Button (kit: Button `brand`)
**Role:** The one primary action of a view: Run, Check, Start session.

Run Cyan fill, Night Ink text in IBM Plex Sans 500 16px, 8px radius, 40px tall, a play icon at the start. Exactly one per view; the secondary action next to it is a ghost button with a Porcelain border. Shortcut hint in a `Kbd` (`⌘ ↵`).

### Code Editor (kit gap: CodeEditor, CodeMirror 6)
**Role:** Where the student writes Python.

White surface (Night Ink in dark), 12px radius, Porcelain border, JetBrains Mono 14px/1.6, line numbers in Iron, active line in Cyan Mist, gutter markers in Fail Red for the line a traceback points to. Syntax colours from the status tones: keywords Tutor Violet, strings Pass Green, numbers Hint Amber, comments Iron, names Graphite. Paste is disabled in exams. New primitive, to be added to the ui-agent kit as an exception with its reason.

### Run Bar
**Role:** The strip under the editor with Run, Reset, Hint and the run status.

Page Slate background, hairline top border, Run Button on the right. Status text on the left in JetBrains Mono 13px: `running…`, `3/5 tests passed · 42 ms`.

### Test Results Panel (kit: Card + Table `appearance`, Badge `tint`)
**Role:** One row per test, after each run.

Each row: a status mark (check in Pass Green, cross in Fail Red, dash in Iron when not run), the test name in mono, and, for a failure, expected vs received in two mono lines. Passed rows sit on Pass Wash, failed rows on Fail Wash. Hidden tests show only their number and outcome, never their content.

### All Tests Passed Bar (kit: Alert `soft-tone`, `variant="success"`)
**Role:** The first and most frequent celebration in the product.

Replaces the run status when every test is green: Pass Wash background, Pass Green check and text "All tests passed", the time taken, and the next step button. No confetti. The bar fades in over 200 ms while the test rows tick one after the other (see Motion).

### Level Trail (kit gap: Trail)
**Role:** Where the learner is in the level, on Today and on the Path page.

One node per module joined by 4px lines: done is a Pass Green disc with a check, current is a Run Cyan ring on Cyan Mist with the line after it filled in cyan up to the lesson reached, next ones are Porcelain rings, and the level exam is a dashed square with a flag. Labels in IBM Plex Sans 13px, the current one bold with a mono "lesson 5 of 7" under it. On phone only the nodes show, with a one-line caption.

### Track Rail (kit gap: TrackRail)
**Role:** The two tracks on the Path page (boards N1, N2): the Python line and the "Python for AI" branch from P3.

One row's slice of a GitHub-style graph, drawn after the home's level graph: the Python lane in Pass Green up to the bands done, Run Cyan into the band in progress and Porcelain after it; the AI lane in violet, dashed while the branch is closed and solid once open, with the elbow leaving the P3 node. Nodes are 28px discs: done with a check, current ringed, locked a dashed disc with a lock, in preparation a dashed violet disc with a clock, the AI exam a dashed disc with a flag. 144px between the two columns on a computer, 64px at the start of the row on a phone, where the two tracks are interleaved in one column. Drawing only (hidden from assistive technology): each row's card says the node's state in words.

### Milestone Stamp (kit gap: Stamp)
**Role:** One milestone on the Milestones tab, in the Today card and in the toast.

A 44px rounded tile with a stroke icon, a title (IBM Plex Sans 700 15px) and a one-line "how to earn it". Earned: Pass Wash tile, Pass Green icon, a small check, the date in mono. In progress: Page Slate tile and a slim Iron bar with `3/5`. Not earned: a dashed Porcelain tile and Slate text. Nothing is hidden or locked, and cyan is never used.

### Milestone Toast (kit: Alert `soft-tone` as a popup)
**Role:** Tells the learner a milestone was just earned.

White card with the one popup shadow, an eyebrow `NEW MILESTONE` in Pass Green, the stamp title and one sentence, a "See milestones" link and a close button. Slides up 12px and fades in over 240 ms, 600 ms after the green bar; `role="status"`, 6 seconds, paused on hover, never takes focus. Several at once become one toast: "2 new milestones".

### Week History (kit gap: WeekHistory)
**Role:** The last 8 weeks (13 on the Milestones tab) as squares.

16–20px squares, 4px radius: goal met in Pass Green, partial in a light green tint, none in Porcelain, this week outlined in Run Cyan. A legend sits below on the Milestones tab.

### Output Console (kit: CodeBlock `variant="soft"`)
**Role:** What `print` wrote.

Page Slate surface, 12px radius, JetBrains Mono 14px, stdout in Graphite, stderr in Fail Red. Scrolls after 12 lines.

### Traceback Viewer (kit gap: Traceback)
**Role:** A Python error made readable.

Header on Fail Wash with the exception type in Fail Red mono bold and the message; frames below, the student's own line highlighted and clickable (moves the editor cursor). Under it, an "Explain this error" ghost button that asks the tutor; the answer appears in a Tutor Note.

### Solution Diff (kit gap: CodeDiff)
**Role:** The student's code against the reference solution, only after the exercise is closed or the solution was asked for.

Two columns on desktop, unified on phone; removed lines on Fail Wash, added on Pass Wash, mono 14px.

### Tutor Note (kit: Card `variant="soft"`, `--violet-soft`)
**Role:** Anything an agent says: hints, explanations, estimates.

Violet Soft background, a 2px Tutor Violet start border, the tutor's mark and name in the eyebrow, body text in Graphite. Hints are numbered (`HINT 1 OF 3`). Levels and estimates always carry the word "estimate".

### Level Badge (kit: Badge `shape`, `tint`)
**Role:** The P1–P5 level and the per-skill estimate.

Mono uppercase `P2`, 4px radius, Cyan Mist background with Deep Link text; the earned level after an exam switches to Pass Wash with Pass Green text.

### Objective Row (kit: Item / checklist)
**Role:** A "can do" objective in the path sidebar.

Status ring (empty, in progress in Run Cyan, done in Pass Green), objective text in IBM Plex Sans 14px, concept tag in mono.

### Eyebrow Label
**Role:** Section and exercise labels.

JetBrains Mono 500 11px uppercase, +0.1em tracking, Slate. Example: `EXERCISE 3 OF 5 · LISTS`.

## Motion

Added with the gamification proposal (PRD Decisions 6). Four moments move, nothing else does: all tests green, lesson finished, a milestone earned, a module or level finished.

- Only `opacity`, `transform` and SVG stroke; 120–300 ms; easing `cubic-bezier(.2,.7,.2,1)`. No loops, bounces or blocking.
- Test rows tick one after another (180 ms stroke, 40 ms stagger), the run bar fades cyan to green (200 ms), the lesson or path progress fills (300 ms), the milestone toast comes last (240 ms, 600 ms later).
- `prefers-reduced-motion: reduce`: only the final state appears, with no movement.
- No sound, ever. Green is earned (tests passed, progress made); using the tutor takes nothing away.

## Simplicity with context

One primary button per view, 16–17px lesson text, generous white space, but always show where the learner is. Today: the "Continue the lesson" card, the level's module bar, the current module's lesson map in a 340px side column. Lesson (desktop): a 260px left column with the lesson outline and the concept recap, a 400px instruction column, and the editor, one-line feedback and compact test list on the right; the lesson header carries breadcrumb, step count and progress, the Tutor toggle and Exit. The tutor is a 380px slide-in drawer (bottom sheet on phone) that opens from the header toggle and closes with ×; it is never open by default. Raw tracebacks and secondary actions are collapsed behind a link.

## Do

- Use Run Cyan for exactly one filled control per view, the action that runs or checks code.
- Put Night Ink text on Run Cyan, never white.
- Reserve Pass Green for tests that passed and progress actually earned; reserve Fail Red for tests that failed and errors.
- Mark everything an agent produced with Tutor Violet and the word "estimate" or the tutor's name.
- Set all code, output, test names and file names in JetBrains Mono; all prose in IBM Plex Sans.
- Separate surfaces with Porcelain hairlines; keep components flat.
- Give light and dark mode the same care: every token has a dark value.

## Don't

- Don't add a second filled accent colour or use cyan for decoration.
- Don't use green or red for anything that isn't a test result or a status.
- Don't celebrate with confetti, mascots or sounds, and don't add points, ranks, leaderboards or streaks that reset; the four motions above are all the interface has.
- Don't show hidden tests, item text or solutions anywhere outside their allowed moment.
- Don't hand-draw a surface, badge or button: compose ui-agent primitives, and add a variant here first when one is missing.
