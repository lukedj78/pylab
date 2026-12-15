import type { Lesson } from "@pylab/curriculum";
import { fakeCurriculum } from "@pylab/curriculum/testing";

/**
 * The curriculum the end-to-end suite runs on: the made-up one, seeded into the test database like an import (see
 * `E2E_CONTENT_SEED` in playwright.config.ts). The tests read the answers from here, never from the real content.
 */
export const fake = fakeCurriculum();

/** A lesson of a module (not a module's project), by id. */
export function lessonOf(id: string): Lesson {
  const lesson = fake.modules.flatMap((module) => module.lessons).find((entry) => entry.id === id);
  if (!lesson) throw new Error(`no lesson ${id}`);
  return lesson;
}
