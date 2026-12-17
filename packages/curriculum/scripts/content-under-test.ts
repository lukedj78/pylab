// The content that the content checks run on (the eval of every item, the path's linearity, the shape of the banks):
// the file named by PYLAB_CONTENT_FILE, an export of the real curriculum (`pnpm --filter @pylab/services content:export`,
// docs/content.md), or else the fake curriculum of @pylab/curriculum/testing. The real curriculum never lives in this
// repository (#210), so CI runs these checks on the fake one; an author runs them on the real one before publishing.
// Written for Node's type stripping (pnpm items:eval runs it without a build).

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  type Band,
  buildContent,
  type ContentData,
  contentRowsOf,
  createCurriculum,
  type ExamForm,
} from "../src/index.ts";
import { fakeContent } from "../testing/fake.ts";

const file = process.env.PYLAB_CONTENT_FILE;

/** Whether the checks run on the real curriculum: only then do the checks of its exact shape apply. */
export const REAL_CONTENT = Boolean(file);

/** The content as written (as the import reads it). */
export const CONTENT_DATA: ContentData = file
  ? // A relative path is read from where the command was typed (pnpm runs the tests inside packages/curriculum).
    (JSON.parse(readFileSync(resolve(process.env.INIT_CWD ?? process.cwd(), file), "utf8")) as ContentData)
  : fakeContent();

/** The content as the app reads it from a release: every schema and every reference checked, items in path order. */
export const CURRICULUM = createCurriculum(buildContent(1, contentRowsOf(CONTENT_DATA)));

export const OBJECTIVES = CURRICULUM.objectives;
export const MISTAKES = CURRICULUM.mistakes;
export const MODULES = CURRICULUM.modules;
export const AI_MODULES = CURRICULUM.aiModules;
/** The AI track's published lessons and projects, module after module. */
export const AI_STEPS = AI_MODULES.flatMap((module) => [
  ...module.lessons,
  ...(module.project ? [module.project] : []),
]);
export const ITEMS = CURRICULUM.items;
export const EXAM_ITEMS = CURRICULUM.examItems;
export const PLACEMENT_ITEMS = CURRICULUM.placementItems;

/** Every exam form of the Python ladder, by band. */
export const EXAM_FORMS: Readonly<Partial<Record<Band, readonly ExamForm[]>>> = CURRICULUM.examForms
  .filter((form) => form.track !== "ai")
  .reduce<Partial<Record<Band, ExamForm[]>>>((byBand, form) => {
    byBand[form.band] = [...(byBand[form.band] ?? []), form];
    return byBand;
  }, {});

/** The AI track's exam forms (#24), in version order. */
export const AI_EXAM_FORMS: readonly ExamForm[] = CURRICULUM.examForms.filter((form) => form.track === "ai");

export const getObjective = (id: string) => CURRICULUM.getObjective(id);
export const getItem = (id: string) => CURRICULUM.getItem(id);
export const getLesson = (id: string) => CURRICULUM.getLesson(id);
export const getExamItem = (id: string) => CURRICULUM.getExamItem(id);
export const getPlacementItem = (id: string) => CURRICULUM.getPlacementItem(id);
export const examForm = (band: Band, version: number) => CURRICULUM.examForm(band, version);
export const hasExam = (band: Band) => CURRICULUM.hasExam(band);
export const pathSteps = () => CURRICULUM.pathSteps();
export const nextStep = (id: string) => CURRICULUM.nextStep(id);
