import { type Curriculum, createCurriculum, type Item } from "@pylab/curriculum";
import { fakeContent, fakeCurriculum } from "@pylab/curriculum/testing";
import type { Db } from "@pylab/db";
import { importContent } from "../src/content-import.ts";

/** The fake curriculum (@pylab/curriculum/testing) as the lookups the services read, for tests that pick its items. */
export const fake = fakeCurriculum();

/**
 * Publishes the fake curriculum as release 1 in a test database, like the import does. Call it on the owner role,
 * before `set role app_rls`: the learner role cannot write content.
 */
export async function seedFakeContent(owner: unknown): Promise<void> {
  await importContent(owner as Db, fakeContent(), { publishedBy: "test" });
}

/** Publishes a curriculum other than the fake one (see `withProjectExam`) as release 1. */
export async function seedCurriculum(owner: unknown, curriculum: Curriculum): Promise<void> {
  const { objectives, mistakes, modules, aiModules, items, examItems, placementItems, examForms } = curriculum;
  await importContent(
    owner as Db,
    { objectives, mistakes, modules, aiModules, items, examItems, placementItems, examForms },
    { publishedBy: "test" },
  );
}

/**
 * The fake curriculum plus a P4 exam made for a test (the fake has none; the real one is content, #2). Its forms reuse the P1 exam's
 * items, with three exercises to write as P4 asks, and end with `project`, a final project of the test's own.
 */
export function withProjectExam(project: Item): Curriculum {
  const forms = fake.examForms
    .filter((form) => form.band === "P1")
    .map((p1) => ({
      band: "P4" as const,
      version: p1.version,
      items: { ...p1.items, write_code: p1.items.write_code.slice(0, 3) },
      project: project.id,
    }));
  return createCurriculum({
    ...fake,
    examItems: [...fake.examItems, project],
    examForms: [...fake.examForms, ...forms],
  });
}
