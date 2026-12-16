import { AI_FIXTURE_ITEM } from "../src/ai-fixture.ts";
import type {
  AiModule,
  ContentData,
  ExamForm,
  Item,
  Lesson,
  Localized,
  Mistake,
  Module,
  ModuleProject,
  Objective,
} from "../src/index.ts";

type Band = "P1" | "P2" | "P3" | "P4" | "P5";

const text = (en: string, it: string = en): Localized => ({ en, it });
const nn = (n: number) => String(n).padStart(2, "0");

// ── Items ────────────────────────────────────────────────────────────────────────────────────────────────────────

/** "What does this print?": prints `n` (the right option is index 1, to catch an answer index read as a position). */
function predict(band: Band, id: number, objective: string, n: number): Item {
  return {
    id: `out-${band.toLowerCase()}-${nn(id)}`,
    kind: "predict_output",
    band,
    objective,
    title: text(`Print ${n}`, `Stampare ${n}`),
    prompt: text("What does this program print?", "Cosa stampa questo programma?"),
    code: `print(${n} + 1)`,
    options: [String(n), String(n + 1), String(n + 2), `${n} + 1`],
    answer: 1,
    rationale: text(`${n} + 1 is ${n + 1}.`, `${n} + 1 fa ${n + 1}.`),
  };
}

function choice(band: Band, id: number, objective: string): Item {
  return {
    id: `mc-${band.toLowerCase()}-${nn(id)}`,
    kind: "multiple_choice",
    band,
    objective,
    title: text(`Question ${id}`, `Domanda ${id}`),
    prompt: text("Which one is a comment?", "Quale è un commento?"),
    code: "# a note\nprint(1)",
    options: [
      text("print(1)", "print(1)"),
      text("# a note", "# una nota"),
      text("Neither", "Nessuno dei due"),
      text("Both", "Entrambi"),
    ],
    answer: 1,
    rationale: text("A line starting with # is a comment.", "Una riga che inizia con # è un commento."),
  };
}

/** Prints `n`; with `hidden`, a second test on another input that the browser never sees. */
function exercise(
  band: Band,
  id: number,
  objective: string,
  n: number,
  extra: { hidden?: boolean; requires?: readonly "for"[]; runner?: "server" } = {},
): Item {
  const solution = extra.requires
    ? `for i in range(1):\n    print(${n})`
    : `number_that_gets_shown_${n} = ${n}\nprint(number_that_gets_shown_${n})`;
  return {
    id: `ex-${band.toLowerCase()}-${nn(id)}`,
    kind: "code_exercise",
    band,
    objective,
    title: text(`Print ${n} again`, `Stampa ${n} ancora`),
    prompt: text(`Write a program that prints ${n}.`, `Scrivi un programma che stampa ${n}.`),
    starter: "# Write your program below",
    solution,
    tests: [
      { name: "prints_the_number", stdout: String(n) },
      ...(extra.hidden ? [{ name: "other_case", stdout: String(n), hidden: true }] : []),
    ],
    ...(extra.requires ? { requires: extra.requires } : {}),
    ...(extra.runner ? { runner: extra.runner } : {}),
  };
}

/** A program that must print `n` but has an unclosed string. */
function bug(band: Band, id: number, objective: string, n: number): Item {
  return {
    id: `bug-${band.toLowerCase()}-${nn(id)}`,
    kind: "fix_bug",
    band,
    objective,
    title: text(`Fix the message ${n}`, `Correggi il messaggio ${n}`),
    prompt: text("This program stops with an error. Fix it.", "Questo programma si ferma con un errore. Correggilo."),
    code: `print("Message ${n})`,
    solution: `print("Message ${n}")`,
    tests: [{ name: "prints_message", stdout: `Message ${n}` }],
    mistake: "unclosed_string",
  };
}

function fill(band: Band, id: number, objective: string, n: number): Item {
  return {
    id: `fill-${band.toLowerCase()}-${nn(id)}`,
    kind: "complete_line",
    band,
    objective,
    title: text(`Complete the line ${n}`, `Completa la riga ${n}`),
    prompt: text(`Complete the program so that it prints ${n}.`, `Completa il programma perché stampi ${n}.`),
    template: `x = ${n}\n____`,
    solution: "print(x)",
    tests: [{ name: "prints_x", stdout: String(n) }],
  };
}

// ── The path: P1 (two modules), P2 and P3 (one each) ─────────────────────────────────────────────────────────────

const OBJECTIVE_IDS = ["P1.BAS.1", "P1.BAS.2", "P1.LOP.1", "P2.FUN.1", "P3.EXC.1"] as const;

function objective(id: (typeof OBJECTIVE_IDS)[number]): Objective {
  const band = id.slice(0, 2) as Band;
  return {
    id,
    band,
    canDo: text(`Fake objective ${id}`, `Obiettivo finto ${id}`),
    focus: text(`fake ${id}`, `finto ${id}`),
    evidence: {
      summary: "≥ 70 % on closed items, 1 program solved",
      checks: [
        { kind: "closed_accuracy", skills: ["read_code", "concepts"], minItems: 2, minAccuracy: 0.7 },
        { kind: "solved_with_tests", skill: "write_code", minSolved: 1 },
      ],
    },
  };
}

const MISTAKES: Mistake[] = [
  {
    code: "unclosed_string",
    exception: "SyntaxError",
    explanation: text(
      "A string must be closed with the same quote.",
      "Una stringa va chiusa con le stesse virgolette.",
    ),
  },
  {
    code: "name_typo",
    exception: "NameError",
    explanation: text("Python only knows the names you created.", "Python conosce solo i nomi che hai creato."),
  },
];

function lesson(
  id: string,
  objectives: string[],
  practice: string[],
  check: string[],
  introduces: Lesson["introduces"] = [],
): Lesson {
  return {
    id,
    title: text(`Lesson ${id}`, `Lezione ${id}`),
    minutes: 8,
    objectives,
    introduces,
    discover: {
      text: text(`A made-up explanation for ${id}.`, `Una spiegazione inventata per ${id}.`),
      example: { code: `print("${id}")`, stdout: id },
    },
    practice,
    check,
    remember: text(`Remember ${id}.`, `Ricorda ${id}.`),
  };
}

function project(id: string, objectives: string[], item: string): ModuleProject {
  return {
    id,
    title: text(`Project ${id}`, `Progetto ${id}`),
    minutes: 12,
    objectives,
    brief: text(`The brief of ${id}.`, `La consegna di ${id}.`),
    item,
    remember: text(`Remember ${id}.`, `Ricorda ${id}.`),
  };
}

function module(id: string, band: Band, lessons: Lesson[], projectStep: ModuleProject): Module {
  return {
    id,
    band,
    title: text(`Module ${id}`, `Modulo ${id}`),
    summary: text(`A made-up module ${id}.`, `Un modulo inventato ${id}.`),
    lessons,
    project: projectStep,
  };
}

// P1 practice: out 01-03, mc 01-04, ex 01-06 (ex-p1-02 has a hidden test, ex-p1-05 needs a loop), fill 01-02, bug 01-03.
const practiceItems: Item[] = [
  predict("P1", 1, "P1.BAS.1", 4),
  exercise("P1", 1, "P1.BAS.1", 7),
  choice("P1", 1, "P1.BAS.1"),
  bug("P1", 1, "P1.BAS.1", 1),
  predict("P1", 2, "P1.BAS.2", 5),
  fill("P1", 1, "P1.BAS.2", 3),
  choice("P1", 2, "P1.BAS.2"),
  bug("P1", 2, "P1.BAS.2", 2),
  predict("P1", 3, "P1.BAS.2", 6),
  exercise("P1", 2, "P1.BAS.2", 8, { hidden: true }),
  choice("P1", 3, "P1.BAS.2"),
  exercise("P1", 3, "P1.BAS.2", 9),
  exercise("P1", 6, "P1.BAS.2", 10, { hidden: true }), // the project of module 1
  fill("P1", 2, "P1.LOP.1", 4),
  exercise("P1", 4, "P1.LOP.1", 11),
  choice("P1", 4, "P1.LOP.1"),
  bug("P1", 3, "P1.LOP.1", 3),
  exercise("P1", 5, "P1.LOP.1", 12, { requires: ["for"] }),
  exercise("P1", 7, "P1.LOP.1", 13, { hidden: true }), // the project of module 2
  predict("P1", 4, "P1.LOP.1", 14),
  exercise("P1", 8, "P1.LOP.1", 15, { runner: "server" }), // async or threaded code: only the server runs it
  predict("P2", 1, "P2.FUN.1", 20),
  choice("P2", 1, "P2.FUN.1"),
  exercise("P2", 1, "P2.FUN.1", 21),
  bug("P2", 1, "P2.FUN.1", 4),
  exercise("P2", 2, "P2.FUN.1", 22, { hidden: true }),
  predict("P3", 1, "P3.EXC.1", 30),
  choice("P3", 1, "P3.EXC.1"),
  exercise("P3", 1, "P3.EXC.1", 31),
  bug("P3", 1, "P3.EXC.1", 5),
  exercise("P3", 2, "P3.EXC.1", 32, { hidden: true }),
];

const modules: Module[] = [
  module(
    "p1-m1",
    "P1",
    [
      lesson("p1-m1-l1", ["P1.BAS.1"], ["out-p1-01", "ex-p1-01", "mc-p1-01"], ["bug-p1-01"], ["arithmetic"]),
      lesson("p1-m1-l2", ["P1.BAS.2"], ["out-p1-02", "fill-p1-01", "mc-p1-02"], ["bug-p1-02"]),
      lesson("p1-m1-l3", ["P1.BAS.2"], ["out-p1-03", "ex-p1-02", "mc-p1-03"], ["ex-p1-03"]),
    ],
    project("p1-m1-project", ["P1.BAS.1", "P1.BAS.2"], "ex-p1-06"),
  ),
  module(
    "p1-m2",
    "P1",
    [
      lesson("p1-m2-l1", ["P1.LOP.1"], ["fill-p1-02", "ex-p1-04", "mc-p1-04"], ["out-p1-04"], ["for", "range"]),
      lesson("p1-m2-l2", ["P1.LOP.1"], ["ex-p1-05", "ex-p1-08"], ["bug-p1-03"]),
    ],
    project("p1-m2-project", ["P1.LOP.1"], "ex-p1-07"),
  ),
  module(
    "p2-m1",
    "P2",
    [lesson("p2-m1-l1", ["P2.FUN.1"], ["out-p2-01", "mc-p2-01", "ex-p2-01"], ["bug-p2-01"], ["def"])],
    project("p2-m1-project", ["P2.FUN.1"], "ex-p2-02"),
  ),
  module(
    "p3-m1",
    "P3",
    [lesson("p3-m1-l1", ["P3.EXC.1"], ["out-p3-01", "mc-p3-01", "ex-p3-01"], ["bug-p3-01"], ["try"])],
    project("p3-m1-project", ["P3.EXC.1"], "ex-p3-02"),
  ),
];

// ── Exams: three forms per band for P1–P3, eighteen items each (the shape of the rules: 12 to read, 4 to write, 2 bugs to fix) ────────

const BANDS_WITH_EXAM = ["P1", "P2", "P3"] as const;
const examBand = (band: Band): Item[] => {
  const area = `${band}.${band === "P1" ? "BAS" : band === "P2" ? "FUN" : "EXC"}.1`;
  return [
    ...[1, 2, 3, 4, 5, 6].map((n) => predict(band, 200 + n, area, 40 + n)),
    ...[1, 2, 3, 4, 5, 6].map((n) => choice(band, 200 + n, area)),
    ...[1, 2, 3, 4].map((n) => exercise(band, 200 + n, area, 50 + n, { hidden: true })),
    ...[1, 2].map((n) => bug(band, 200 + n, area, 60 + n)),
  ];
};

const rotate = <T>(list: readonly T[], by: number): T[] => [...list.slice(by), ...list.slice(0, by)];

function examForms(): ExamForm[] {
  return BANDS_WITH_EXAM.flatMap((band) => {
    const b = band.toLowerCase();
    const ids = (prefix: string, count: number) =>
      Array.from({ length: count }, (_, i) => `${prefix}-${b}-${200 + i + 1}`);
    return [1, 2, 3].map(
      (version): ExamForm => ({
        band,
        version,
        // Each version asks the same items in another order: enough to tell the versions apart in a test.
        items: {
          read_code: rotate(ids("out", 6), version - 1),
          concepts: rotate(ids("mc", 6), version - 1),
          write_code: rotate(ids("ex", 4), version - 1),
          debug: rotate(ids("bug", 2), version - 1),
        },
      }),
    );
  });
}

// ── Placement: three items per band (P1–P5) and skill, hidden tests on every code item ──────────────────────────────

function placementItems(): Item[] {
  return (["P1", "P2", "P3", "P4", "P5"] as const).flatMap((band) => {
    const area = `${band}.AAA`;
    const numbers = [1, 2, 3];
    return [
      ...numbers.map((n) => choice(band, 100 + n, area)),
      ...numbers.map((n) => predict(band, 100 + n, area, 70 + n)),
      ...numbers.map((n) => bug(band, 100 + n, area, 80 + n)),
      ...numbers.map((n) => exercise(band, 100 + n, area, 90 + n, { hidden: true })),
    ];
  });
}

// ── The "Python for AI" track: A1 with two lessons and its project, A2–A4 one lesson each (so the AI exam can open),
// A5 planned only (in preparation) ────────────────────────────────────────────────────────────────────────────────

const AI_OBJECTIVE_IDS = ["A1.DAT.1", "A1.DAT.2", "A2.LLM.1", "A3.TLS.1", "A4.AGT.1", "A5.TRN.1"] as const;

function aiObjective(id: (typeof AI_OBJECTIVE_IDS)[number]): Objective {
  // `objective` takes a Python id only for its type; the band of every AI objective is P3, where the track branches.
  return {
    ...objective("P3.EXC.1"),
    id,
    band: "P3",
    canDo: text(`Fake AI objective ${id}`, `Obiettivo AI finto ${id}`),
    focus: text(`fake ${id}`, `finto ${id}`),
    evidence: {
      summary: "1 program solved",
      checks: [{ kind: "solved_with_tests", skill: "write_code", minSolved: 1 }],
    },
  };
}

/** An AI item: the same fake shapes as the Python ones, with the module in the id (`ex-a1-01`) and band P3. */
function aiItem(
  make: (band: Band, id: number, objective: string, n: number) => Item,
  module: string,
  id: number,
  objective: string,
  n: number,
): Item {
  const item = make("P3", id, objective, n);
  return { ...item, id: item.id.replace("-p3-", `-${module}-`) };
}

const { requires: _requires, ...fixture } = AI_FIXTURE_ITEM;
const a2Exercise: Item = {
  ...fixture,
  id: "ex-a2-01",
  objective: "A2.LLM.1",
  tests: fixture.tests.map((test) => ({ ...test, name: test.name.replaceAll(" ", "_") })),
};

const aiItems: Item[] = [
  aiItem(predict, "a1", 1, "A1.DAT.1", 100),
  aiItem(exercise, "a1", 1, "A1.DAT.1", 101),
  aiItem((band, id, objective) => choice(band, id, objective), "a1", 1, "A1.DAT.1", 0),
  aiItem(bug, "a1", 1, "A1.DAT.2", 6),
  aiItem((band, id, objective, n) => exercise(band, id, objective, n, { hidden: true }), "a1", 2, "A1.DAT.2", 102),
  // A2 talks to the simulated model: its exercise is the recorded one of `AI_FIXTURE_ITEM`.
  aiItem((band, id, objective) => choice(band, id, objective), "a2", 1, "A2.LLM.1", 0),
  a2Exercise,
  ...(
    [
      ["a3", "A3.TLS.1"],
      ["a4", "A4.AGT.1"],
    ] as const
  ).flatMap(([module, objective], index) => [
    aiItem(predict, module, 1, objective, 110 + index),
    aiItem(
      (band, id, objective, n) => exercise(band, id, objective, n, { hidden: true }),
      module,
      1,
      objective,
      120 + index,
    ),
  ]),
];

/** A2's first lesson: its example calls `pylab_ai`, answered by a recorded response. */
const a2Lesson: Lesson = {
  ...lesson("a2-l1", ["A2.LLM.1"], ["mc-a2-01"], ["ex-a2-01"], ["input", "dict", "list", "f_string", "index"]),
  discover: {
    text: text("A made-up explanation for a2-l1.", "Una spiegazione inventata per a2-l1."),
    example: {
      code: 'import pylab_ai\n\nprint(pylab_ai.complete("Say hello in Italian").text)',
      stdout: "Ciao!",
      ai: [{ match: { contains: ["hello", "italian"] }, response: { text: "Ciao!" } }],
    },
  },
};

const planned = (title: string, objectives: string[]) => ({ title: text(title, `${title} (it)`), objectives });

function aiModule(
  id: AiModule["id"],
  objectives: string[],
  extra: Partial<Pick<AiModule, "optional" | "lessons" | "project">> = {},
): AiModule {
  return {
    id,
    track: "ai",
    band: "P3",
    title: text(`AI module ${id}`, `Modulo AI ${id}`),
    summary: text(`A made-up AI module ${id}.`, `Un modulo AI inventato ${id}.`),
    optional: extra.optional ?? false,
    objectives,
    plan: {
      lessons: objectives.map((objectiveId, index) => planned(`Planned lesson ${index + 1} of ${id}`, [objectiveId])),
      project: planned(`Planned project of ${id}`, objectives),
    },
    lessons: extra.lessons ?? [],
    project: extra.project ?? null,
  };
}

const aiModules: AiModule[] = [
  aiModule("a1", ["A1.DAT.1", "A1.DAT.2"], {
    lessons: [
      lesson("a1-l1", ["A1.DAT.1"], ["out-a1-01", "ex-a1-01"], ["mc-a1-01"], ["import"]),
      lesson("a1-l2", ["A1.DAT.2"], ["bug-a1-01"], ["ex-a1-01"]),
    ],
    project: project("a1-project", ["A1.DAT.1", "A1.DAT.2"], "ex-a1-02"),
  }),
  aiModule("a2", ["A2.LLM.1"], { lessons: [a2Lesson], project: project("a2-project", ["A2.LLM.1"], "ex-a2-01") }),
  aiModule("a3", ["A3.TLS.1"], {
    lessons: [lesson("a3-l1", ["A3.TLS.1"], ["out-a3-01"], ["ex-a3-01"])],
    project: project("a3-project", ["A3.TLS.1"], "ex-a3-01"),
  }),
  aiModule("a4", ["A4.AGT.1"], {
    lessons: [lesson("a4-l1", ["A4.AGT.1"], ["out-a4-01"], ["ex-a4-01"])],
    project: project("a4-project", ["A4.AGT.1"], "ex-a4-01"),
  }),
  aiModule("a5", ["A5.TRN.1"], { optional: true }),
];

/** The whole fake curriculum, as the import would read it from the repository. */
export function fakeContent(): ContentData {
  return {
    objectives: [...OBJECTIVE_IDS.map(objective), ...AI_OBJECTIVE_IDS.map(aiObjective)],
    mistakes: MISTAKES,
    modules,
    aiModules,
    items: [...practiceItems, ...aiItems],
    examItems: BANDS_WITH_EXAM.flatMap(examBand),
    placementItems: placementItems(),
    examForms: examForms(),
  };
}
