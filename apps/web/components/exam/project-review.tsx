import type { ExamOutcome, ProjectOutcome, RubricNote } from "@pylab/services";
import { getTranslations } from "next-intl/server";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/cn";

const eyebrow = "m-0 font-mono text-caption uppercase tracking-[0.18em] text-muted-foreground";

type Part = ExamOutcome["parts"][number];

/**
 * One part of the result (E3, E4), as a row: passed or not, and what it reached. In P4–P5, writing code also lists its
 * exercises, the project's hidden tests and the review (#166), since the project is part of it.
 */
export async function ResultPartRow({
  part,
  project,
  withNeeded,
}: {
  part: Part;
  project: ProjectOutcome | null;
  /** E4: what a part not passed needed. */
  withNeeded: boolean;
}) {
  const t = await getTranslations("ExamResult");
  const tExam = await getTranslations("Exam");
  const tone = (passed: boolean) => (passed ? "text-(--success)" : "text-(--destructive)");
  const mark = (passed: boolean) => (
    <>
      <span aria-hidden>{passed ? "✓ " : "✗ "}</span>
      <span className="sr-only">{passed ? t("passed") : t("notPassed")} · </span>
    </>
  );
  const summary = part.carried
    ? t("carried")
    : part.part === 1
      ? !part.passed && withNeeded
        ? t("percentNeeded", { value: Math.round(part.score * 100), needed: Math.round(part.needed * 100) })
        : t("percent", { value: Math.round(part.score * 100) })
      : !part.passed && withNeeded
        ? t("countNeeded", { score: part.score, of: part.of, needed: part.needed })
        : t("count", { score: part.score, of: part.of });
  const withProject = part.part === 2 && project !== null && !part.carried;

  return (
    <li
      className="flex flex-col gap-2 border-t border-halo py-3 first:border-t-0"
      data-testid={`exam-result-part-${part.part}`}
    >
      <div className="flex items-center justify-between gap-3">
        <span>{tExam(`parts.${part.part}.title`)}</span>
        <span className={cn("font-mono text-sm", tone(part.passed))}>
          {mark(part.passed)}
          {withProject ? (part.passed ? t("writePassed") : t("writeToRepeat")) : summary}
        </span>
      </div>
      {withProject ? (
        <ul className="m-0 flex list-none flex-col gap-1 border-s-2 border-halo ps-3 text-sm text-muted-foreground">
          <SubRow label={t("exercises")} testId="exam-result-exercises">
            {t("count", { score: part.score, of: part.of })}
          </SubRow>
          {project.tests ? (
            <SubRow label={t("projectTests")} testId="exam-result-project-tests">
              <span className={tone(project.testsPassed)}>
                {t("count", { score: project.tests.passed, of: project.tests.total })}
              </span>
            </SubRow>
          ) : null}
          {project.criteria ? (
            <SubRow label={t("projectReview")} testId="exam-result-project-review">
              <span className={tone(project.rubric === "met")}>
                {project.rubric === "met"
                  ? t("reviewCount", { met: project.criteria.met, total: project.criteria.total })
                  : t("reviewNeeded", project.criteria)}
              </span>
            </SubRow>
          ) : null}
        </ul>
      ) : null}
    </li>
  );
}

function SubRow({ label, testId, children }: { label: string; testId: string; children: React.ReactNode }) {
  return (
    <li className="flex items-center justify-between gap-3" data-testid={testId}>
      <span>{label}</span>
      <span className="font-mono">{children}</span>
    </li>
  );
}

/**
 * The review of the final project (E3, E4; #166): what is good and what to improve, from the run that decided, each
 * criterion with the assessor's note and the line it is about. E4 lists what to improve first. Never a verdict on the
 * program: the tests decide that, and the footnote says so.
 */
export async function ProjectReview({ project, improveFirst }: { project: ProjectOutcome; improveFirst: boolean }) {
  const t = await getTranslations("ExamResult");
  if (!project.rubric) return null;
  const good = <ReviewList title={t("good")} notes={project.good} met testId="exam-review-good" />;
  const improve = <ReviewList title={t("improve")} notes={project.improve} met={false} testId="exam-review-improve" />;
  return (
    <Card size="sm" className="w-full gap-3 text-start" data-testid="exam-project-review">
      <h2 className={eyebrow}>{t("reviewTitle")}</h2>
      {improveFirst ? (
        <>
          {improve}
          {good}
        </>
      ) : (
        <>
          {good}
          {improve}
        </>
      )}
    </Card>
  );
}

async function ReviewList({
  title,
  notes,
  met,
  testId,
}: {
  title: string;
  notes: readonly RubricNote[];
  met: boolean;
  testId: string;
}) {
  const t = await getTranslations("ExamResult");
  if (notes.length === 0) return null;
  return (
    <section className="flex flex-col gap-2" data-testid={testId}>
      <h3 className="m-0 font-label text-sm">{title}</h3>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {notes.map((note) => (
          <li key={note.criterion} className="flex items-start gap-2 text-sm" data-testid="exam-review-note">
            <span aria-hidden className={cn("font-mono", met ? "text-(--success)" : "text-(--destructive)")}>
              {met ? "✓" : "✗"}
            </span>
            <span className="min-w-0 flex-1">
              <span className="font-label">{t(`criteria.${note.criterion}`)}</span>{" "}
              <span className="text-muted-foreground">
                <NoteText text={note.note} />{" "}
                <span className="font-mono text-caption">
                  ({t("lineRef", { line: note.line })}
                  {note.function ? ` · ${note.function}` : ""})
                </span>
              </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The assessor's note, with `inline code` shown as code. It is plain text: nothing in it is markup. */
function NoteText({ text }: { text: string }) {
  const pieces = text.split("`");
  return (
    <>
      {pieces.map((piece, index) =>
        index % 2 === 1 ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: the pieces of one note never move
          <code key={index} className="rounded-(--radius-sm) bg-page px-1 font-mono text-[0.95em] text-foreground">
            {piece}
          </code>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: the pieces of one note never move
          <span key={index}>{piece}</span>
        ),
      )}
    </>
  );
}
