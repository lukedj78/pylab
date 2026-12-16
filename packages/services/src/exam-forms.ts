import { examFixturesOn } from "@pylab/config";
import type { Band } from "@pylab/contracts";
import { type Curriculum, EXAM_FIXTURE_FORMS, EXAM_FIXTURE_PROJECT, type ExamForm, type Item } from "@pylab/curriculum";

/**
 * The exams as the services see them: the written ones (the published curriculum's forms), and on the e2e server only
 * (EXAM_FIXTURES_E2E=1, never on Vercel) the stand-in P4 and P5 exams that test the final project and the end of the
 * scale without the real content (#166, #2, #3). Every exam read in the services goes through here.
 */

const fixtures = () => examFixturesOn();

/** A version of a band's exam, or undefined when it is not written. */
export function examFormOf(curriculum: Curriculum, band: Band, version: number): ExamForm | undefined {
  return (
    curriculum.examForm(band, version) ??
    (fixtures() ? EXAM_FIXTURE_FORMS.find((form) => form.band === band && form.version === version) : undefined)
  );
}

/** Whether a band's exam exists. */
export function examExists(curriculum: Curriculum, band: Band): boolean {
  return curriculum.hasExam(band) || (fixtures() && EXAM_FIXTURE_FORMS.some((form) => form.band === band));
}

/** An exam item by id, the stand-in project included on the e2e server. */
export function examItemOf(curriculum: Curriculum, id: string): Item | undefined {
  return (
    curriculum.getExamItem(id) ?? (fixtures() && id === EXAM_FIXTURE_PROJECT.id ? EXAM_FIXTURE_PROJECT : undefined)
  );
}
