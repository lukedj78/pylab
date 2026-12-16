// Prints every code item as a run batch for the sandbox eval (packages/sandbox/scripts/run-batch.ts): the reference
// program and its output tests, grouped by module. The JSON holds item text, so it only ever goes down a pipe, never
// into a log: the eval prints ids and numbers only.
//
// Usage: node packages/curriculum/scripts/items-batch.ts | node packages/sandbox/scripts/run-batch.ts
// It runs on the fake curriculum, or on the real one with PYLAB_CONTENT_FILE=<export.json> (scripts/content-under-test.ts).
import { fillTemplate, type Item } from "../src/index.ts";
import {
  AI_EXAM_FORMS,
  AI_MODULES,
  EXAM_FORMS,
  EXAM_ITEMS,
  ITEMS,
  MODULES,
  PLACEMENT_ITEMS,
} from "./content-under-test.ts";

type CodeItem = Exclude<Item, { kind: "multiple_choice" | "predict_output" }>;

const isCodeItem = (item: Item): item is CodeItem => item.kind !== "multiple_choice" && item.kind !== "predict_output";

/** The constructs a learner's program must use, enforced by the sandbox: the reference solution must use them too. */
const requiresOf = (item: CodeItem) =>
  item.kind === "code_exercise" && item.requires ? [...item.requires] : undefined;

/** The simulated model's recorded responses, which the learner's run gets too. */
const aiOf = (item: CodeItem) => (item.ai?.length ? [...item.ai] : undefined);

/** The program that must pass the tests: the reference solution (in its template, for complete_line). */
function referenceProgram(item: CodeItem): string {
  return item.kind === "complete_line" ? fillTemplate(item.template, item.solution) : item.solution;
}

const moduleOf = new Map<string, string>();
for (const module of MODULES) {
  for (const lesson of module.lessons)
    for (const id of [...lesson.practice, ...lesson.check]) moduleOf.set(id, module.id);
  moduleOf.set(module.project.item, module.id);
}
for (const module of AI_MODULES) {
  for (const lesson of module.lessons)
    for (const id of [...lesson.practice, ...lesson.check]) moduleOf.set(id, module.id);
  if (module.project) moduleOf.set(module.project.item, module.id);
}

const practice = ITEMS.filter(isCodeItem).map((item) => ({
  id: item.id,
  // An item no lesson uses yet is still checked, under its band.
  group: moduleOf.get(item.id) ?? `${item.band} (not in a module)`,
  // Async and threaded code runs on the server in practice too (#163): Pyodide cannot run it.
  ...(item.runner === "server" ? { serverOnly: true } : {}),
  code: referenceProgram(item),
  cases: item.tests.map((test) => ({ name: test.name, stdin: test.stdin, stdout: test.stdout })),
  requires: requiresOf(item),
  ai: aiOf(item),
}));

// The placement bank: graded on the server sandbox only, so it is checked there, hidden tests included.
const placement = PLACEMENT_ITEMS.filter(isCodeItem).map((item) => ({
  id: item.id,
  group: `placement ${item.band}`,
  serverOnly: true,
  code: referenceProgram(item),
  cases: item.tests.map((test) => ({ name: test.name, stdin: test.stdin, stdout: test.stdout })),
  requires: requiresOf(item),
  ai: aiOf(item),
}));

// The exam bank: also server-only (hidden tests), grouped by the version of the exam each item belongs to.
const examGroup = new Map<string, string>();
for (const [band, forms] of Object.entries(EXAM_FORMS)) {
  for (const form of forms ?? []) {
    for (const ids of Object.values(form.items))
      for (const id of ids) examGroup.set(id, `exam ${band} v${form.version}`);
    // P4–P5: the final project, checked with the version it belongs to (#167).
    if (form.project) examGroup.set(form.project, `exam ${band} v${form.version}`);
  }
}
// The AI track's exam (#24): its items and project, with their recorded model answers.
for (const form of AI_EXAM_FORMS) {
  for (const id of [...Object.values(form.items).flat(), ...(form.project ? [form.project] : [])])
    examGroup.set(id, `exam AI v${form.version}`);
}
const exam = EXAM_ITEMS.filter(isCodeItem).map((item) => ({
  id: item.id,
  group: examGroup.get(item.id) ?? `exam ${item.band} (not in a version)`,
  serverOnly: true,
  code: referenceProgram(item),
  cases: item.tests.map((test) => ({ name: test.name, stdin: test.stdin, stdout: test.stdout })),
  requires: requiresOf(item),
  ai: aiOf(item),
}));

process.stdout.write(JSON.stringify([...practice, ...placement, ...exam]));
