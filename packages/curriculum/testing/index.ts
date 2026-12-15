import {
  buildContent,
  type ContentData,
  type ContentRow,
  type Curriculum,
  contentRowsOf,
  createCurriculum,
} from "../src/index.ts";
import { fakeContent } from "./fake.ts";

/**
 * A small invented curriculum for unit tests and end-to-end tests (issue #207): the same shapes as the real one (three
 * bands with lessons and projects, every item kind, hidden tests, exam forms, a placement bank) with a few made-up
 * items each, so the tests do not depend on the real content, which lives in the database. Nothing here is taught to
 * anyone, and it never goes into the app: tests seed it into the database like an import.
 */
export { fakeContent };

/** The fake curriculum as database rows (what the import writes), at one version. */
export function fakeRows(version = 1): ContentRow[] {
  return contentRowsOf(fakeContent(), version);
}

/** The fake curriculum as a published release, with the lookups the app uses. */
export function fakeCurriculum(release = 1): Curriculum {
  return createCurriculum(buildContent(release, fakeRows()));
}

export type { ContentData };
