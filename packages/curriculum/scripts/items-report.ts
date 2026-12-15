// Prints the item bank and the exam bank as numbers only (no item text), for pull request descriptions.
//
// Usage: pnpm --filter @pylab/curriculum items:report
import { ITEM_KIND_SKILL, type Item } from "../src/index.ts";
import { EXAM_FORMS, getExamItem, ITEMS, MODULES, OBJECTIVES } from "./content-under-test.ts";

const kinds = ["multiple_choice", "predict_output", "complete_line", "code_exercise", "fix_bug"] as const;
const row = (cells: readonly (string | number)[]) => `| ${cells.join(" | ")} |`;

const lines: string[] = [];
lines.push(row(["Module", "Lessons", "Project", ...kinds, "Items"]));
lines.push(row(Array(kinds.length + 4).fill("---")));
for (const module of MODULES) {
  const ids = new Set([
    ...module.lessons.flatMap((lesson) => [...lesson.practice, ...lesson.check]),
    module.project.item,
  ]);
  const items = ITEMS.filter((item) => ids.has(item.id));
  lines.push(
    row([
      module.id,
      module.lessons.length,
      1,
      ...kinds.map((kind) => items.filter((item) => item.kind === kind).length),
      items.length,
    ]),
  );
}
lines.push(
  row([
    "**Total**",
    MODULES.reduce((n, m) => n + m.lessons.length, 0),
    MODULES.length,
    ...kinds.map((kind) => ITEMS.filter((item) => item.kind === kind).length),
    ITEMS.length,
  ]),
);

lines.push("");
lines.push(row(["Objective", "read_code", "write_code", "debug", "concepts"]));
lines.push(row(["---", "---", "---", "---", "---"]));
for (const objective of OBJECTIVES) {
  const items = ITEMS.filter((item) => item.objective === objective.id);
  const count = (skill: string) => items.filter((item) => ITEM_KIND_SKILL[item.kind] === skill).length;
  lines.push(row([objective.id, count("read_code"), count("write_code"), count("debug"), count("concepts")]));
}

const codeItems = ITEMS.filter((item) => "tests" in item);
const tests = codeItems.flatMap((item) => ("tests" in item ? item.tests : []));
const hidden = tests.filter((test) => "hidden" in test && test.hidden).length;
const closed = ITEMS.filter((item) => "answer" in item);
const positions = [0, 1, 2, 3].map((p) => closed.filter((item) => "answer" in item && item.answer === p).length);
lines.push("");
lines.push(`Tests: ${tests.length} on ${codeItems.length} code items (${hidden} hidden).`);
lines.push(`Answer positions of the ${closed.length} closed items: ${positions.join(" / ")}.`);

// The exams: per version, items by skill and by area (the middle part of the objective id), hidden tests.
const skills = ["read_code", "concepts", "write_code", "debug"] as const;
lines.push("");
lines.push(row(["Exam", ...skills, "Areas", "Tests (hidden)", "Answer positions", "Project tests (hidden)"]));
lines.push(row(Array(skills.length + 5).fill("---")));
for (const forms of Object.values(EXAM_FORMS)) {
  for (const form of forms ?? []) {
    const items = skills.flatMap((skill) => form.items[skill].map(getExamItem)).filter((item): item is Item => !!item);
    const areas = new Map<string, number>();
    for (const item of items) {
      const area = item.objective.split(".")[1] ?? "?";
      areas.set(area, (areas.get(area) ?? 0) + 1);
    }
    const formTests = items.flatMap((item) => ("tests" in item ? item.tests : []));
    const formHidden = formTests.filter((test) => "hidden" in test && test.hidden).length;
    const answers = [0, 1, 2, 3].map((p) => items.filter((item) => "answer" in item && item.answer === p).length);
    // P4–P5: the final project's tests, counted apart from the items' (#167).
    const project = form.project ? getExamItem(form.project) : undefined;
    const projectTests = project && "tests" in project ? project.tests : [];
    const projectHidden = projectTests.filter((test) => "hidden" in test && test.hidden).length;
    lines.push(
      row([
        `${form.band} v${form.version}`,
        ...skills.map((skill) => form.items[skill].length),
        [...areas].map(([area, n]) => `${area} ${n}`).join(", "),
        `${formTests.length} (${formHidden})`,
        answers.join(" / "),
        project ? `${projectTests.length} (${projectHidden})` : "—",
      ]),
    );
  }
}
console.log(lines.join("\n"));
