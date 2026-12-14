/**
 * Every number the policy uses, in one place, so a reviewer reads the rules and a change shows in one diff. The PRD
 * fixes the rules (sessions of 10–15 minutes, a 2-minute review first, weekly goal and streak weeks only); values it
 * does not give are marked "assumed", to tune with the first learners.
 */
export const POLICY = {
  review: {
    /** PRD §Principio guida: two minutes of review at the start of a session. */
    minutes: 2,
    /** Cards in those two minutes (assumed: about 25 seconds a card; boards C1 and C6 show five). */
    maxCards: 5,
  },
  week: {
    /** Practice days per week that meet the goal (board C1: "3 sessioni su 5"; assumed). */
    goalDays: 5,
    /** Weeks start on Monday (Italian calendar, board C1: L M M G V S D). */
    startsOn: 1,
  },
  milestones: {
    /** Exercises of one lesson passed at the first attempt for "Al primo colpo" (PRD Decisions 6; assumed). */
    firstTryExercises: 3,
    /** Review cards remembered in a row for "Memoria in forma" (assumed; needs the review of #26). */
    reviewCards: 5,
    /** Practice days for "Tre sessioni" and "Dieci sessioni": the D7 and D30 thresholds of the PRD §Measurement. */
    sessionsFew: 3,
    sessionsMany: 10,
    /** Weeks in a row that met the goal for "4 settimane di fila". */
    streakWeeks: 4,
  },
} as const;
