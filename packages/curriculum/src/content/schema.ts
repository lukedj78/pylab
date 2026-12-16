import { AI_TRACK_BRANCHES_FROM, type AiRecording, aiModuleIdSchema, aiRecordingsSchema } from "@pylab/contracts";
import { z } from "zod";
import type {
  AiModule,
  CodeExerciseItem,
  CompleteLineItem,
  Construct,
  FixBugItem,
  Item,
  ItemTest,
  Lesson,
  Localized,
  Mistake,
  Module,
  ModuleProject,
  MultipleChoiceItem,
  Objective,
  PredictOutputItem,
  Runner,
} from "../types.ts";
import {
  bandSchema,
  itemIdSchema,
  lessonIdSchema,
  objectiveIdSchema,
  pythonModuleIdSchema,
  type skillSchema,
} from "../vocabulary.ts";

/**
 * The curriculum as it is stored in the database (content_entries and content_keys, issue #206): one Zod schema per
 * entry type for the part a learner may see, and one for the secret part of an item. Every object is strict, so a
 * public part that carries a solution, a right option, a rationale or a hidden test is refused by name, not dropped.
 * The schemas follow the TypeScript types in ../types.ts; the assertions at the bottom of this file fail to compile
 * when the two drift apart.
 */

/** What a content entry is: the same list as the database's CHECK on content_entries.type. */
export const CONTENT_TYPES = [
  "module",
  "lesson",
  "item",
  "exam_item",
  "exam_form",
  "placement_item",
  "objective",
  "mistake",
] as const;
export const contentTypeSchema = z.enum(CONTENT_TYPES);
export type ContentType = z.infer<typeof contentTypeSchema>;

/** The three item banks, by entry type: practice, the level-up exams, the placement test. */
export const ITEM_CONTENT_TYPES = ["item", "exam_item", "placement_item"] as const;
export type ItemContentType = (typeof ITEM_CONTENT_TYPES)[number];
export function isItemContentType(type: ContentType): type is ItemContentType {
  return (ITEM_CONTENT_TYPES as readonly string[]).includes(type);
}

const text = z.string().min(1);
const localized = z.strictObject({ en: text, it: text });

/**
 * A construct name. The list grows with each band (types.ts `Construct`), and which names exist is checked where they
 * are detected (the linear-path check, Python `ast`); here only the shape.
 */
const construct = z.string().regex(/^[a-z][a-z_]*$/) as unknown as z.ZodType<Construct>;
const runner = z.enum(["browser", "server"]);

/** A test a learner may see. There is no `hidden` flag: hidden tests live only in the secret part. */
const visibleTest = z.strictObject({ name: text, stdin: z.string().optional(), stdout: z.string() });
/** A hidden test, in the secret part: same shape, never sent to the browser. */
const hiddenTest = visibleTest;

const itemBase = {
  id: itemIdSchema,
  band: bandSchema,
  /**
   * A practice objective id (`P1.LOP.3`, `A1.DAT.2` on the AI track), or the area a placement or exam item samples
   * (`P3.EXC`).
   */
  objective: z.string().regex(/^(P|A)[1-5]\.[A-Z]{3}(\.[1-9]\d*)?$/),
  runner: runner.optional(),
  title: localized,
  prompt: localized,
};

export const publicMultipleChoiceSchema = z.strictObject({
  ...itemBase,
  kind: z.literal("multiple_choice"),
  code: z.string().optional(),
  options: z.tuple([localized, localized, localized, localized]),
});

export const publicPredictOutputSchema = z.strictObject({
  ...itemBase,
  kind: z.literal("predict_output"),
  code: text,
  stdin: z.string().optional(),
  options: z.tuple([z.string(), z.string(), z.string(), z.string()]),
});

export const publicCompleteLineSchema = z.strictObject({
  ...itemBase,
  kind: z.literal("complete_line"),
  template: text,
  tests: z.array(visibleTest),
  /** The simulated model's recorded responses: public, the browser runs them (#231). */
  ai: aiRecordingsSchema.optional(),
});

export const publicCodeExerciseSchema = z.strictObject({
  ...itemBase,
  kind: z.literal("code_exercise"),
  starter: z.string(),
  tests: z.array(visibleTest),
  requires: z.array(construct).optional(),
  ai: aiRecordingsSchema.optional(),
});

export const publicFixBugSchema = z.strictObject({
  ...itemBase,
  kind: z.literal("fix_bug"),
  code: text,
  tests: z.array(visibleTest),
  mistake: text,
  ai: aiRecordingsSchema.optional(),
});

/** The part of an item a learner may see, for every kind. */
export const publicItemSchema = z.discriminatedUnion("kind", [
  publicMultipleChoiceSchema,
  publicPredictOutputSchema,
  publicCompleteLineSchema,
  publicCodeExerciseSchema,
  publicFixBugSchema,
]);
export type PublicItem = z.infer<typeof publicItemSchema>;

/** The secret part of a closed item (multiple choice, predict the output): the right option and why. */
export const closedKeySchema = z.strictObject({
  answer: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  rationale: localized,
});
/** The secret part of a code item: the reference solution (a whole line for complete_line) and the hidden tests. */
export const codeKeySchema = z.strictObject({ solution: text, hiddenTests: z.array(hiddenTest) });
export type ClosedKey = z.infer<typeof closedKeySchema>;
export type CodeKey = z.infer<typeof codeKeySchema>;
export type ItemKey = ClosedKey | CodeKey;

const evidenceCheck = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("closed_accuracy"),
    skills: z.array(z.enum(["concepts", "read_code"])).min(1),
    minItems: z.number().int().min(1),
    minAccuracy: z.number().min(0).max(1),
  }),
  z.strictObject({
    kind: z.literal("solved_with_tests"),
    skill: z.enum(["write_code", "debug"]),
    minSolved: z.number().int().min(1),
  }),
]);

export const objectiveSchema = z.strictObject({
  id: objectiveIdSchema,
  band: bandSchema,
  canDo: localized,
  focus: localized,
  evidence: z.strictObject({ summary: text, checks: z.array(evidenceCheck).min(1) }),
});

export const mistakeSchema = z.strictObject({ code: text, exception: text.nullable(), explanation: localized });

const minutes = z.number().int().min(1).max(120);

export const lessonSchema = z.strictObject({
  id: lessonIdSchema,
  title: localized,
  minutes,
  objectives: z.array(objectiveIdSchema).min(1),
  introduces: z.array(construct),
  discover: z.strictObject({
    text: localized,
    example: z.strictObject({
      code: text,
      stdin: z.string().optional(),
      stdout: z.string(),
      error: z.string().optional(),
      runner: runner.optional(),
      ai: aiRecordingsSchema.optional(),
    }),
  }),
  practice: z.array(itemIdSchema).min(1),
  check: z.array(itemIdSchema).min(1),
  remember: localized,
});

export const moduleProjectSchema = z.strictObject({
  id: lessonIdSchema,
  title: localized,
  minutes,
  objectives: z.array(objectiveIdSchema).min(1),
  brief: localized,
  item: itemIdSchema,
  remember: localized,
});

/** A `lesson` entry is a lesson or the project that closes a module (`<band>-m<n>-project`). */
export const lessonEntrySchema = z.union([lessonSchema, moduleProjectSchema]);

/** A module refers to its lessons and project by id, in order; each is an entry of its own. */
export const moduleEntrySchema = z
  .strictObject({
    id: pythonModuleIdSchema,
    band: bandSchema,
    title: localized,
    summary: localized,
    lessons: z.array(lessonIdSchema).min(1),
    project: lessonIdSchema,
  })
  .superRefine((module, ctx) => {
    // A Python module holds its own steps only (`p3-m1-l2`), never a lesson of another module or of the AI track.
    for (const id of [...module.lessons, module.project]) {
      if (!id.startsWith(`${module.id}-`))
        ctx.addIssue({ code: "custom", message: `lesson ${id} is not of ${module.id}` });
    }
  });
export type ModuleEntry = z.infer<typeof moduleEntrySchema>;

/** The area code of each AI module's objectives (`A1.DAT.2`). */
export const AI_MODULE_AREAS = { a1: "DAT", a2: "LLM", a3: "TLS", a4: "AGT", a5: "TRN" } as const;

const plannedStep = z.strictObject({ title: localized, objectives: z.array(objectiveIdSchema).min(1) });

/**
 * A module of the "Python for AI" track (`a1`…`a5`, types.ts `AiModule`): stored as a `module` entry like a Python
 * one, told apart by `track`. Its band is the one the track branches from. The lessons and project written so far
 * are referred to by id; the plan holds the whole module (4 to 6 lessons and a project) before they are written.
 */
export const aiModuleEntrySchema = z
  .strictObject({
    id: aiModuleIdSchema,
    track: z.literal("ai"),
    band: z.literal(AI_TRACK_BRANCHES_FROM),
    title: localized,
    summary: localized,
    optional: z.boolean(),
    objectives: z.array(objectiveIdSchema).min(1).max(6),
    plan: z.strictObject({ lessons: z.array(plannedStep).min(1).max(6), project: plannedStep }),
    lessons: z.array(lessonIdSchema),
    project: lessonIdSchema.nullable(),
  })
  .superRefine((module, ctx) => {
    const prefix = `${module.id.toUpperCase()}.${AI_MODULE_AREAS[module.id]}.`;
    for (const id of module.objectives) {
      if (!id.startsWith(prefix)) ctx.addIssue({ code: "custom", message: `objective ${id} is not of ${module.id}` });
    }
    if (new Set(module.objectives).size !== module.objectives.length) {
      ctx.addIssue({ code: "custom", message: "an objective is listed twice" });
    }
    const covered = new Set([...module.plan.lessons, module.plan.project].flatMap((step) => step.objectives));
    for (const id of module.objectives) {
      if (!covered.has(id)) ctx.addIssue({ code: "custom", message: `no planned lesson covers ${id}` });
    }
    for (const id of covered) {
      if (!module.objectives.includes(id)) {
        ctx.addIssue({ code: "custom", message: `the plan covers ${id}, not an objective of ${module.id}` });
      }
    }
    module.lessons.forEach((id, index) => {
      if (id !== `${module.id}-l${index + 1}`) ctx.addIssue({ code: "custom", message: `lesson ${id} out of order` });
    });
    if (module.lessons.length > module.plan.lessons.length) {
      ctx.addIssue({ code: "custom", message: "more lessons than planned" });
    }
    if (module.project !== null && module.lessons.length < module.plan.lessons.length) {
      ctx.addIssue({ code: "custom", message: "the project comes once every planned lesson is published" });
    }
    if (module.project !== null && module.project !== `${module.id}-project`) {
      ctx.addIssue({ code: "custom", message: `project ${module.project} is not ${module.id}-project` });
    }
  });
export type AiModuleEntry = z.infer<typeof aiModuleEntrySchema>;

/** A `module` entry: a Python module, or an AI one (it carries `track: "ai"`). */
export const anyModuleEntrySchema = z.union([moduleEntrySchema, aiModuleEntrySchema]);

/** Whether a module entry belongs to the AI track. */
export function isAiModuleEntry(entry: ModuleEntry | AiModuleEntry): entry is AiModuleEntry {
  return "track" in entry && entry.track === "ai";
}

/** One fixed version of a band's exam: item ids of the exam bank per skill, in the order they are asked. */
export const examFormSchema = z.strictObject({
  band: bandSchema,
  version: z.number().int().min(1).max(9),
  items: z.strictObject({
    read_code: z.array(itemIdSchema),
    write_code: z.array(itemIdSchema),
    debug: z.array(itemIdSchema),
    concepts: z.array(itemIdSchema),
  }),
  /** P4–P5 and the AI exam: the final project, a code exercise of the exam bank asked after the debugging (#166). */
  project: itemIdSchema.optional(),
  /** The AI track's exam (#20): its band is the one the track leaves from (P3), as for the AI modules. */
  track: z.literal("ai").optional(),
});

/** The entry id of an exam form: `exam-p1-v2`, and `exam-ai-v2` for the AI track's exam. */
export function examFormId(form: { band: string; version: number; track?: string }): string {
  return form.track === "ai" ? `exam-ai-v${form.version}` : `exam-${form.band.toLowerCase()}-v${form.version}`;
}

/** The public part's schema for each entry type. */
export const PUBLIC_SCHEMAS = {
  module: anyModuleEntrySchema,
  lesson: lessonEntrySchema,
  item: publicItemSchema,
  exam_item: publicItemSchema,
  placement_item: publicItemSchema,
  exam_form: examFormSchema,
  objective: objectiveSchema,
  mistake: mistakeSchema,
} as const satisfies Record<ContentType, z.ZodType>;

/** The secret part's schema for an item of this kind (every item has one: closed items keep the right option). */
export function keySchemaFor(kind: Item["kind"]): typeof closedKeySchema | typeof codeKeySchema {
  return kind === "multiple_choice" || kind === "predict_output" ? closedKeySchema : codeKeySchema;
}

/** Splits an item into what may be shown and what stays secret. Visible tests keep their order, hidden ones too. */
export function splitItem(item: Item): { public: PublicItem; key: ItemKey } {
  switch (item.kind) {
    case "multiple_choice":
    case "predict_output": {
      const { answer, rationale, ...shown } = item;
      return { public: publicItemSchema.parse(shown), key: { answer, rationale } };
    }
    case "complete_line":
    case "code_exercise":
    case "fix_bug": {
      const { solution, tests, ...shown } = item;
      const strip = ({ hidden: _hidden, ...test }: ItemTest) => test;
      return {
        public: publicItemSchema.parse({ ...shown, tests: tests.filter((test) => !test.hidden).map(strip) }),
        key: { solution, hiddenTests: tests.filter((test) => test.hidden).map(strip) },
      };
    }
  }
}

/**
 * The whole item again from its two parts: visible tests first, then the hidden ones (marked `hidden`). Throws when
 * the key does not fit the item's kind.
 */
export function assembleItem(shown: PublicItem, key: unknown): Item {
  switch (shown.kind) {
    case "multiple_choice": {
      const { answer, rationale } = closedKeySchema.parse(key);
      return { ...shown, answer, rationale } satisfies MultipleChoiceItem;
    }
    case "predict_output": {
      const { answer, rationale } = closedKeySchema.parse(key);
      return { ...shown, answer, rationale } satisfies PredictOutputItem;
    }
    case "complete_line":
    case "code_exercise":
    case "fix_bug": {
      const { solution, hiddenTests } = codeKeySchema.parse(key);
      const tests: ItemTest[] = [...shown.tests, ...hiddenTests.map((test) => ({ ...test, hidden: true }))];
      return { ...shown, solution, tests } satisfies CompleteLineItem | CodeExerciseItem | FixBugItem;
    }
  }
}

// Drift checks: each schema's output must be the TypeScript type (and the type must fit the schema's input), so a
// field added to one side and not the other breaks the typecheck here.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
type Assert<T extends true> = T;
// Recorded responses are the contract's own (mutable) type: their JSON values are recursive, so they are not unwrapped.
type Mutable<T> = T extends AiRecording ? T : T extends object ? { -readonly [K in keyof T]: Mutable<T[K]> } : T;
type Shown<T> = Mutable<Omit<T, "answer" | "rationale" | "solution" | "tests">>;
export type SchemaDriftChecks = [
  Assert<Same<z.infer<typeof localized>, Mutable<Localized>>>,
  Assert<Same<z.infer<typeof runner>, Runner>>,
  Assert<Same<z.infer<typeof objectiveSchema>, Mutable<Objective>>>,
  Assert<Same<z.infer<typeof mistakeSchema>, Mutable<Mistake>>>,
  Assert<Same<z.infer<typeof lessonSchema>, Mutable<Lesson>>>,
  Assert<Same<z.infer<typeof moduleProjectSchema>, Mutable<ModuleProject>>>,
  Assert<Same<keyof z.infer<typeof moduleEntrySchema>, keyof Module>>,
  Assert<
    Same<Omit<z.infer<typeof moduleEntrySchema>, "lessons" | "project">, Mutable<Omit<Module, "lessons" | "project">>>
  >,
  Assert<Same<keyof z.infer<typeof aiModuleEntrySchema>, keyof AiModule>>,
  Assert<
    Same<
      Omit<z.infer<typeof aiModuleEntrySchema>, "lessons" | "project">,
      Mutable<Omit<AiModule, "lessons" | "project">>
    >
  >,
  Assert<Same<z.infer<typeof publicMultipleChoiceSchema>, Shown<MultipleChoiceItem>>>,
  Assert<Same<z.infer<typeof publicPredictOutputSchema>, Shown<PredictOutputItem>>>,
  Assert<Same<Omit<z.infer<typeof publicCompleteLineSchema>, "tests">, Shown<CompleteLineItem>>>,
  Assert<Same<Omit<z.infer<typeof publicCodeExerciseSchema>, "tests">, Shown<CodeExerciseItem>>>,
  Assert<Same<Omit<z.infer<typeof publicFixBugSchema>, "tests">, Shown<FixBugItem>>>,
  Assert<Same<z.infer<typeof visibleTest>, Mutable<Omit<ItemTest, "hidden">>>>,
  Assert<Same<z.infer<typeof examFormSchema>["items"], Record<z.infer<typeof skillSchema>, string[]>>>,
];
