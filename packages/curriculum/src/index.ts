import type { Item } from "./types.ts";

// The curriculum itself (objectives, lessons, items with their solutions and hidden tests, exams, the placement bank)
// lives in the database, never in this repository (issues #207, #210, docs/content.md). This package holds its types,
// the schemas and the loader that check a release, the lookups the app uses, and fixtures for tests.

export { AI_FIXTURE_ITEM } from "./ai-fixture.ts";
export { aiRecordingLeaks } from "./ai-recordings.ts";
export { type ContentComparison, compareContent, rowFingerprint } from "./content/compare.ts";
export { type Curriculum, createCurriculum } from "./content/curriculum.ts";
export { type ContentData, contentRowsOf } from "./content/export.ts";
export {
  buildContent,
  ContentError,
  type ContentLoader,
  type ContentLoaderOptions,
  type ContentRow,
  type ContentSource,
  type CurriculumContent,
  createContentLoader,
} from "./content/loader.ts";
export * from "./content/schema.ts";
export * from "./define.ts";
export * from "./doc-links.ts";
export {
  AI_EXAM_FIXTURE_FORMS,
  AI_EXAM_FIXTURE_PROJECT,
  ALL_EXAM_FIXTURE_FORMS,
  EXAM_FIXTURE_FORMS,
  EXAM_FIXTURE_PROJECT,
} from "./exam/fixture.ts";
export { EXAM_PARTS, type ExamForm, type ExamPartNumber } from "./exam/index.ts";
export type * from "./types.ts";
export * from "./vocabulary.ts";

/** The tests a learner may see: hidden tests stay on the server. */
export function visibleTests(item: Item): readonly { name: string; stdin?: string; stdout: string }[] {
  if (item.kind === "multiple_choice" || item.kind === "predict_output") return [];
  return item.tests.filter((test) => !("hidden" in test && test.hidden));
}
