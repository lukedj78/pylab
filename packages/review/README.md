# @pylab/review

Spaced repetition for PyLab (PRD US-11, «ripasso FSRS»), ported from Fluently's `review` package. Pure logic, no
database access: `packages/db` stores the cards (`review_cards`, `review_logs`), `packages/services` is the door the
pages use, and the review mix (which due cards open a session, at most five in two minutes) is a rule of
`@pylab/progress-policy`.

- **Scheduling**: FSRS-6 through `ts-fsrs`, desired retention 0.90, no fuzz, no same-day learning steps (a forgotten
  card comes back on a later day). Preset weights; re-optimising needs about 1,000 reviews.
- **Cards**: one per finished lesson (`newCard`), first due the day after. A module's mini-project has no card.
- **Items**: each review asks one of the lesson's closed items (predict the output, multiple choice), the check's first,
  then the practice's, turning at every review (`itemFor`). The feedback brings back the lesson's "remember" line.
- **Grading**: automatic (`gradeAnswer`): wrong → again; right and slow → hard; right → good; right and fast → easy.
  The times grow with the lines of code to read (assumed values, `TIME`).
- **Learned**: stability of at least 7 days.
