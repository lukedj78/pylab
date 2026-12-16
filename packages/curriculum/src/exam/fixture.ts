import { py } from "../define.ts";
import type { CodeExerciseItem } from "../types.ts";
import type { ExamForm } from "./index.ts";

/**
 * Stand-in P4 and P5 exams for the end-to-end tests of the final project (#166) and of the exam that completes the
 * scale (#3): the real exams (#2, #3) are content, in the database, which the e2e server does not hold. Never part of a
 * published release: @pylab/services reaches it only on the e2e server (EXAM_FIXTURES_E2E=1, never on
 * Vercel). Parts 1–3 ask P2 exam items by id (the first version's, three of its four exercises, as P4 and P5 ask), which the
 * e2e database holds from the fake curriculum (@pylab/curriculum/testing); the project is the one item written here.
 */
export const EXAM_FIXTURE_PROJECT: CodeExerciseItem = {
  id: "ex-p4-990",
  kind: "code_exercise",
  band: "P4",
  objective: "P2.FUN.2",
  title: { en: "Booking register", it: "Registro delle prenotazioni" },
  prompt: {
    en: [
      "A small restaurant keeps its bookings as lines of text. Write the functions that read them and answer the manager's three questions.",
      "## Input\nLines like Rossi;monday;4 (name, day, seats), one per line, until the end of the input.",
      "## What to compute\nThe seats booked for each day, in alphabetical order of the day, as day: seats; then busiest: and the day with most seats; then skipped: and how many lines were badly written, which are skipped without stopping the program.",
      "## Example\nWith three valid lines for monday of 2, 4 and 0 seats, monday has 6 seats.",
    ].join("\n\n"),
    it: [
      "Un piccolo ristorante tiene le prenotazioni come righe di testo. Scrivi le funzioni che le leggono e rispondono a tre domande del gestore.",
      "## Input\nRighe come Rossi;monday;4 (nome, giorno, posti), una per riga, fino alla fine dell'input.",
      "## Cosa calcolare\nI posti prenotati per giorno, in ordine alfabetico del giorno, come giorno: posti; poi busiest: e il giorno con più posti; poi skipped: e quante righe erano scritte male, che vanno scartate senza fermare il programma.",
      "## Esempio\nCon tre righe valide per monday da 2, 4 e 0 posti, monday ha 6 posti.",
    ].join("\n\n"),
  },
  starter: py`
    import sys


    def parse_booking(line: str) -> tuple[str, int] | None:
        # Return (day, seats), or None when the line is badly written
        return None


    lines = sys.stdin.read().splitlines()
  `,
  solution: py`
    import sys


    def parse_booking(line: str) -> tuple[str, int] | None:
        parts = line.split(";")
        if len(parts) != 3:
            return None
        try:
            return parts[1].strip(), int(parts[2])
        except ValueError:
            return None


    def seats_per_day(lines: list[str]) -> tuple[dict[str, int], int]:
        totals: dict[str, int] = {}
        skipped = 0
        for line in lines:
            booking = parse_booking(line)
            if booking is None:
                skipped += 1
                continue
            day, seats = booking
            totals[day] = totals.get(day, 0) + seats
        return totals, skipped


    def print_report(totals: dict[str, int], skipped: int) -> None:
        for day in sorted(totals):
            print(f"{day}: {totals[day]}")
        print(f"busiest: {max(sorted(totals), key=totals.get)}")
        print(f"skipped: {skipped}")


    print_report(*seats_per_day(sys.stdin.read().splitlines()))
  `,
  tests: [
    {
      name: "one_day",
      stdin: "Rossi;monday;2\nBianchi;monday;4\nVerdi;monday;0\n",
      stdout: "monday: 6\nbusiest: monday\nskipped: 0",
    },
    {
      name: "two_days",
      stdin: "Rossi;monday;2\nBianchi;tuesday;5\nNeri;monday;1\n",
      stdout: "monday: 3\ntuesday: 5\nbusiest: tuesday\nskipped: 0",
      hidden: true,
    },
    {
      name: "bad_lines",
      stdin: "Rossi;monday;2\nnot a booking\nBianchi;friday;many\nNeri;friday;3\n",
      stdout: "friday: 3\nmonday: 2\nbusiest: friday\nskipped: 2",
      hidden: true,
    },
    {
      name: "tie",
      stdin: "Rossi;sunday;4\nBianchi;friday;4\n",
      stdout: "friday: 4\nsunday: 4\nbusiest: friday\nskipped: 0",
      hidden: true,
    },
  ],
};

/** `count` P2 exam item ids of one kind, from 201: the numbering of every exam bank's first version. */
const ids = (prefix: string, count: number) => Array.from({ length: count }, (_, i) => `${prefix}-p2-${201 + i}`);

/** One version of a stand-in exam: P2 items in parts 1–3 and the project above. */
const standIn = (band: "P4" | "P5"): ExamForm => ({
  band,
  version: 1,
  items: {
    read_code: ids("out", 6),
    concepts: ids("mc", 6),
    write_code: ids("ex", 3),
    debug: ids("bug", 2),
  },
  project: EXAM_FIXTURE_PROJECT.id,
});

/** The stand-in P4 exam (#166) and the stand-in P5 exam, whose pass completes the scale (#3): one version each. */
export const EXAM_FIXTURE_FORMS: readonly ExamForm[] = [standIn("P4"), standIn("P5")];

/**
 * The stand-in final project of the AI track's exam (#20), for its end-to-end tests: the e2e server's model is a fake
 * provider that answers every request with the same text, so the project checks what a program does with the model's
 * answer (it calls it, and stops), never the answer's words. Served only on the e2e server, like the forms above.
 */
export const AI_EXAM_FIXTURE_PROJECT: CodeExerciseItem = {
  id: "ex-a4-990",
  kind: "code_exercise",
  band: "P3",
  objective: "A1.DAT.1",
  title: { en: "Ask the model once", it: "Chiedi una volta al modello" },
  prompt: {
    en: [
      "Read a question from the input, ask the model with pylab_ai.complete, and report what happened.",
      "## Output\nanswered: yes when the model's answer has some text, else answered: no; then calls: and the number of calls made.",
    ].join("\n\n"),
    it: [
      "Leggi una domanda dall'input, chiedila al modello con pylab_ai.complete e riporta cosa è successo.",
      "## Output\nanswered: yes quando la risposta del modello ha del testo, altrimenti answered: no; poi calls: e il numero di chiamate fatte.",
    ].join("\n\n"),
  },
  starter: py`
    import pylab_ai

    question = input()
    # Ask the model, then print answered: yes or no, and calls: 1
  `,
  solution: py`
    import pylab_ai

    question = input()
    response = pylab_ai.complete([{"role": "user", "content": question}])
    print("answered:", "yes" if response.text.strip() else "no")
    print("calls:", 1)
  `,
  tests: [
    { name: "a question", stdin: "What is a token?\n", stdout: "answered: yes\ncalls: 1" },
    { name: "another question", stdin: "What is an embedding?\n", stdout: "answered: yes\ncalls: 1", hidden: true },
  ],
};

/**
 * The stand-in AI exam: P2 items in parts 1–3 (the e2e database holds them) and the project above, in the three versions
 * the rules ask for (the same items: only the version a learner gets differs).
 */
export const AI_EXAM_FIXTURE_FORMS: readonly ExamForm[] = [1, 2, 3].map((version) => ({
  band: "P3",
  track: "ai",
  version,
  items: {
    read_code: ids("out", 6),
    concepts: ids("mc", 6),
    write_code: ids("ex", 3),
    debug: ids("bug", 2),
  },
  project: AI_EXAM_FIXTURE_PROJECT.id,
}));

/** Every stand-in exam: the P4 and P5 ones and the AI track's (#20). */
export const ALL_EXAM_FIXTURE_FORMS: readonly ExamForm[] = [...EXAM_FIXTURE_FORMS, ...AI_EXAM_FIXTURE_FORMS];
