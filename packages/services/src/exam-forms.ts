import { examFixturesOn } from "@pylab/config";
import type { Band, Track } from "@pylab/contracts";
import {
  AI_EXAM_FIXTURE_PROJECT,
  ALL_EXAM_FIXTURE_FORMS,
  type Curriculum,
  EXAM_FIXTURE_PROJECT,
  type ExamForm,
  type Item,
} from "@pylab/curriculum";

/**
 * The exams as the services see them: the written ones (the published curriculum's forms), and on the e2e server only
 * (EXAM_FIXTURES_E2E=1, never on Vercel) the stand-in P4 and P5 exams that test the final project and the end of the
 * scale without the real content (#166, #2, #3). Every exam read in the services goes through here.
 */

const fixtures = () => examFixturesOn();

const isAi = (form: ExamForm) => form.track === "ai";

/** A version of a band's exam (or, with `track` "ai", of the AI track's exam), or undefined when it is not written. */
export function examFormOf(
  curriculum: Curriculum,
  band: Band,
  version: number,
  track: Track = "python",
): ExamForm | undefined {
  if (track === "ai") {
    return (
      curriculum.aiExamForm(version) ??
      (fixtures() ? ALL_EXAM_FIXTURE_FORMS.find((form) => isAi(form) && form.version === version) : undefined)
    );
  }
  return (
    curriculum.examForm(band, version) ??
    (fixtures()
      ? ALL_EXAM_FIXTURE_FORMS.find((form) => !isAi(form) && form.band === band && form.version === version)
      : undefined)
  );
}

/** Whether a band's exam exists (or, with `track` "ai", the AI track's). */
export function examExists(curriculum: Curriculum, band: Band, track: Track = "python"): boolean {
  if (track === "ai") return curriculum.hasAiExam() || (fixtures() && ALL_EXAM_FIXTURE_FORMS.some(isAi));
  return (
    curriculum.hasExam(band) || (fixtures() && ALL_EXAM_FIXTURE_FORMS.some((form) => !isAi(form) && form.band === band))
  );
}

/** An exam item by id, the stand-in projects included on the e2e server. */
export function examItemOf(curriculum: Curriculum, id: string): Item | undefined {
  const fixture = [EXAM_FIXTURE_PROJECT, AI_EXAM_FIXTURE_PROJECT].find((item) => item.id === id);
  return curriculum.getExamItem(id) ?? (fixtures() ? fixture : undefined);
}
