import { examFixturesOn } from "@pylab/config";
import type { Band } from "@pylab/contracts";
import {
  EXAM_FIXTURE_FORMS,
  EXAM_FIXTURE_PROJECT,
  type ExamForm,
  examForm,
  getExamItem,
  hasExam,
  type Item,
} from "@pylab/curriculum";

/**
 * The exams as the services see them: the written ones (@pylab/curriculum EXAM_FORMS), and on the e2e server only
 * (EXAM_FIXTURES_E2E=1, never on Vercel) the stand-in P4 exam that tests the final project before the real one is
 * written (#166, #167). Every exam read in the services goes through here.
 */

const fixtures = () => examFixturesOn();

/** A version of a band's exam, or undefined when it is not written. */
export function examFormOf(band: Band, version: number): ExamForm | undefined {
  return (
    examForm(band, version) ??
    (fixtures() ? EXAM_FIXTURE_FORMS.find((form) => form.band === band && form.version === version) : undefined)
  );
}

/** Whether a band's exam exists. */
export function examExists(band: Band): boolean {
  return hasExam(band) || (fixtures() && EXAM_FIXTURE_FORMS.some((form) => form.band === band));
}

/** An exam item by id, the stand-in project included on the e2e server. */
export function examItemOf(id: string): Item | undefined {
  return getExamItem(id) ?? (fixtures() && id === EXAM_FIXTURE_PROJECT.id ? EXAM_FIXTURE_PROJECT : undefined);
}
