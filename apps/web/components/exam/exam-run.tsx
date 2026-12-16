"use client";

import type { ExamView } from "@pylab/services";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { answerExamAction, type ExamActionResult, runAiProjectAction } from "@/app/[locale]/app/exam/actions";
import { PylabMark } from "@/components/app/pylab-mark";
import { type RunView, viewOf } from "@/components/lesson/run-code";
import type { ClosedClientItem, CodeClientItem, Lang } from "@/components/lesson/types";
import { useOnline, usePython } from "@/components/lesson/use-python";
import { PythonWarmup } from "@/components/lesson/warmup";
import { SessionExpiredDialog } from "@/components/pylab/session-expired-dialog";
import { Button } from "@/components/ui/button";
import { CodeBlock, CodeBlockContent } from "@/components/ui/code-block";
import { CodeEditor } from "@/components/ui/code-editor";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { Label } from "@/components/ui/label";
import { OutputConsole } from "@/components/ui/output-console";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { RunBar, RunBarActions, RunBarStatus } from "@/components/ui/run-bar";
import { renameTracebackFile } from "@/components/ui/traceback-parse";
import { Link, useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { examBase } from "@/lib/exam-paths";
import { useModKey } from "@/lib/use-mod-key";

type ItemView = Extract<ExamView, { kind: "item" }>;
type Problem = "failed" | "stale" | "limit" | "offline" | "unavailable" | null;
type Answer = { kind: "choice"; choice: number } | { kind: "code"; code: string };

const eyebrowClass = "m-0 font-mono text-caption uppercase tracking-[0.18em] text-muted-foreground";

const draftKey = (attemptId: string, itemId: string) => `pylab:exam:${attemptId}:${itemId}`;

/**
 * The exam under way (board E2): the part, its suggested time, and one item. Every answer is final and goes to the
 * server, which never tells right or wrong before the end. No tutor anywhere on this page, and the editor refuses
 * paste and drop: exam code is written here. A reload asks the same item of the same version.
 */
export function ExamRun({ view, lang }: { view: ItemView; lang: Lang }) {
  const t = useTranslations("Exam");
  const router = useRouter();
  const online = useOnline();
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<Problem>(null);
  const [sessionLost, setSessionLost] = useState(false);

  const send = async (answer: Answer) => {
    if (sending) return;
    if (!online) return setProblem("offline");
    setSending(true);
    setProblem(null);
    let result: ExamActionResult;
    try {
      result = await answerExamAction({ attemptId: view.attemptId, itemId: view.item.id, ...answer });
    } catch {
      result = { ok: false, error: "failed" };
    }
    if (result.ok) {
      if (answer.kind === "code") forgetDraft(view.attemptId, view.item.id);
      // The last answer of a P4–P5 exam may leave the project being assessed (#166): the run page shows it.
      const base = examBase(view.track);
      if (result.done && !result.assessing) router.replace(`${base}/result`);
      else router.replace(`${base}/run`);
      router.refresh();
      return;
    }
    setSending(false);
    if (result.error === "session") return setSessionLost(true);
    setProblem(result.error);
    if (result.error === "stale") router.refresh();
  };

  const item = view.item;
  const closed = item.kind === "multiple_choice" || item.kind === "predict_output";

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="sticky top-0 z-20 border-b border-halo bg-background">
        <div className="flex h-14 items-center gap-6 px-6 max-md:gap-3 max-md:px-4">
          <span className="max-md:hidden">
            <PylabMark />
          </span>
          <p className="m-0 min-w-0 flex-1 truncate font-label text-sm" data-testid="exam-part">
            {t(view.project ? "headerProject" : "header", { band: view.band, part: view.partIndex, parts: view.parts })}
          </p>
          <Timer endsAt={view.endsAt} />
        </div>
      </header>

      <SessionExpiredDialog open={sessionLost} onSignedIn={() => setSessionLost(false)} />

      {closed ? (
        <ClosedQuestion
          key={item.id}
          item={item}
          eyebrow={t("question", { number: view.position, total: view.items.length })}
          lang={lang}
          sending={sending}
          problem={problem}
          onAnswer={send}
        />
      ) : (
        <CodeQuestion
          key={item.id}
          view={view}
          item={item}
          lang={lang}
          sending={sending}
          problem={problem}
          onAnswer={send}
        />
      )}
    </div>
  );
}

/** The part's suggested time, counting down; past it, the exam goes on (the rules set no hard limit). */
function Timer({ endsAt }: { endsAt: Date }) {
  const t = useTranslations("Exam");
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const left = now === null ? null : Math.max(0, Math.round((new Date(endsAt).getTime() - now) / 1000));
  const text =
    left === null ? "--:--" : `${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}`;
  return (
    <p
      className="m-0 flex items-center gap-1.5 rounded-(--radius-sm) bg-warning-soft px-2.5 py-1 font-mono text-sm"
      data-testid="exam-timer"
    >
      <span aria-hidden>⏱</span>
      <span className="sr-only">{t("timeLeft")}</span>
      <span>{text}</span>
      {left === 0 ? <span className="font-sans text-caption">{t("timeOver")}</span> : null}
    </p>
  );
}

function ProblemLine({ problem }: { problem: Problem }) {
  const t = useTranslations("Exam");
  const tLesson = useTranslations("Lesson");
  if (!problem) return null;
  const text = problem === "offline" ? tLesson("offlineTitle") : t(`problem.${problem}`);
  return (
    <p
      role={problem === "stale" ? "status" : "alert"}
      className={cn("m-0 text-sm", problem === "stale" ? "text-muted-foreground" : "text-destructive")}
      data-testid="exam-problem"
    >
      {text}
    </p>
  );
}

/** Part 1: a closed question, in order. The choice is final once confirmed. */
function ClosedQuestion({
  item,
  eyebrow,
  lang,
  sending,
  problem,
  onAnswer,
}: {
  item: ClosedClientItem;
  eyebrow: string;
  lang: Lang;
  sending: boolean;
  problem: Problem;
  onAnswer: (answer: Answer) => void;
}) {
  const t = useTranslations("Exam");
  const tLesson = useTranslations("Lesson");
  const [choice, setChoice] = useState<string | null>(null);
  const options = item.options.map((option) => (typeof option === "string" ? option : option[lang]));
  return (
    <main className="mx-auto flex w-full max-w-[640px] flex-col gap-4 px-(--page-gutter) py-12 max-md:py-6">
      <p className={eyebrowClass}>{eyebrow}</p>
      <h1 className="m-0 font-heading text-heading" id="exam-prompt">
        {item.prompt[lang]}
      </h1>
      {item.code ? (
        <CodeBlock>
          <CodeBlockContent>{renameTracebackFile(item.code, "main.py", tLesson("exerciseFile"))}</CodeBlockContent>
        </CodeBlock>
      ) : null}
      <RadioGroup
        value={choice ?? ""}
        onValueChange={(value) => typeof value === "string" && setChoice(value)}
        aria-labelledby="exam-prompt"
        className="gap-3"
      >
        {options.map((option, index) => {
          const value = String(index);
          return (
            <Label
              key={value}
              className={cn(
                "flex cursor-pointer items-center gap-3 rounded-(--radius-surface) border border-halo bg-card px-4 py-3",
                item.kind === "predict_output" && "font-mono whitespace-pre-wrap",
                choice === value && "border-brand bg-selected",
              )}
            >
              <RadioGroupItem value={value} disabled={sending} />
              <span className="flex-1">{option}</span>
            </Label>
          );
        })}
      </RadioGroup>
      <ProblemLine problem={problem} />
      <div className="flex justify-end">
        <Button
          variant="brand"
          disabled={choice === null}
          pending={sending}
          onClick={() => choice !== null && onAnswer({ kind: "choice", choice: Number(choice) })}
          data-testid="exam-confirm"
        >
          {t("confirm")}
        </Button>
      </div>
    </main>
  );
}

/**
 * Parts 2 and 3: an exercise or a bug. The tabs move between the exercises not handed in yet; Run tries the code in
 * the browser on the example as often as they like; Hand in is final, run on the server against every test.
 *
 * Part 4 in P4–P5, the final project (board E2 "Final project", #166): the parts done above it instead of the tabs,
 * the brief in a few headed paragraphs, a larger editor that says when it last saved, and "Hand in the project", after
 * which the hidden tests and the review run on the server.
 */
function CodeQuestion({
  view,
  item,
  lang,
  sending,
  problem,
  onAnswer,
}: {
  view: ItemView;
  item: CodeClientItem;
  lang: Lang;
  sending: boolean;
  problem: Problem;
  onAnswer: (answer: Answer) => void;
}) {
  const t = useTranslations("Exam");
  const tLesson = useTranslations("Lesson");
  const modKey = useModKey();
  const python = usePython();
  const [code, setCode] = useState(item.starter);
  const [output, setOutput] = useState<RunView | null>(null);
  const [running, setRunning] = useState(false);
  const [runFailed, setRunFailed] = useState(false);
  const [pasteRefused, setPasteRefused] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  // The AI exam's project (#20): Run goes to the server, with the real model, and says what the cap allows.
  const [aiSpend, setAiSpend] = useState(view.aiProject);
  const [aiNotice, setAiNotice] = useState<"capReached" | "runCapReached" | "unavailable" | "limit" | null>(null);
  const now = useNow(view.project ? 5_000 : null);
  const example = item.tests[0];
  const label = view.part === 3 ? "bug" : "exercise";
  const savedSeconds = savedAt === null || now === null ? null : Math.max(0, Math.round((now - savedAt) / 1000));

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(draftKey(view.attemptId, item.id));
      if (saved !== null) setCode(saved);
    } catch {
      // Storage off: the starter stays.
    }
  }, [view.attemptId, item.id]);

  const change = (value: string) => {
    setCode(value);
    try {
      window.localStorage.setItem(draftKey(view.attemptId, item.id), value);
      setSavedAt(Date.now());
    } catch {
      // Storage full or off: the code stays in the editor.
    }
  };

  const runOnServer = async () => {
    if (running || !view.aiProject) return;
    setRunning(true);
    setRunFailed(false);
    setAiNotice(null);
    try {
      const result = await runAiProjectAction({ attemptId: view.attemptId, code });
      if (result.ok) {
        setOutput(viewOf(result.run));
        setAiSpend({ ...view.aiProject, spentEur: result.run.spentEur, capEur: result.run.capEur });
        if (result.run.unavailable) setAiNotice("unavailable");
        else if (result.run.capReached) {
          setAiNotice(result.run.spentEur >= result.run.capEur * 0.999 ? "capReached" : "runCapReached");
        }
      } else if (result.error === "unavailable" || result.error === "limit") setAiNotice(result.error);
      else setRunFailed(true);
    } catch {
      setRunFailed(true);
    }
    setRunning(false);
  };

  const run = async () => {
    if (view.aiProject) return runOnServer();
    if (python.state !== "ready" || running) return;
    setRunning(true);
    setRunFailed(false);
    try {
      setOutput(
        viewOf(await python.run({ code, stdin: example?.stdin, ai: item.ai.length ? [...item.ai] : undefined })),
      );
    } catch {
      setRunFailed(true);
    }
    setRunning(false);
  };

  return (
    <main
      className={cn(
        "mx-auto flex w-full flex-col gap-6 px-(--page-gutter) py-8 max-md:py-6",
        view.project ? "max-w-[1240px]" : "max-w-[1100px]",
      )}
    >
      {view.project ? (
        <PartSteps view={view} />
      ) : (
        <nav aria-label={t("exercises")}>
          <ol className="m-0 flex list-none flex-wrap gap-2 p-0">
            {view.items.map((entry, index) => {
              const current = entry.id === item.id;
              const name = t(`tab.${label}`, { number: index + 1 });
              const className = cn(
                "inline-flex items-center gap-1 rounded-(--radius-sm) px-3 py-1.5 font-label text-sm no-underline",
                current ? "bg-selected text-(--link)" : "text-muted-foreground",
                entry.done && "bg-page",
              );
              return (
                <li key={entry.id}>
                  {entry.done ? (
                    <span className={className} data-testid="exam-tab-done">
                      {name}
                      <span aria-hidden>✓</span>
                      <span className="sr-only">{t("handedIn")}</span>
                    </span>
                  ) : current ? (
                    <span className={className} aria-current="step">
                      {name}
                    </span>
                  ) : (
                    <Link
                      href={{ pathname: `${examBase(view.track)}/run`, query: { item: entry.id } }}
                      className={cn(className, "hover:text-foreground")}
                      data-testid="exam-tab"
                    >
                      {name}
                    </Link>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>
      )}

      <div
        className={cn(
          "grid gap-8 max-md:gap-5",
          view.project
            ? "md:grid-cols-[minmax(0,380px)_minmax(0,1fr)]"
            : "md:grid-cols-[minmax(0,400px)_minmax(0,1fr)]",
        )}
      >
        {view.project ? (
          <section className="flex min-w-0 flex-col gap-4" data-testid="exam-project-brief">
            <p className={eyebrowClass}>{t("projectEyebrow")}</p>
            <h1 className="m-0 font-heading text-heading">{item.title[lang]}</h1>
            <Brief text={item.prompt[lang]} />
            <p className="m-0 text-caption text-muted-foreground">{t("projectNote")}</p>
          </section>
        ) : (
          <section className="flex min-w-0 flex-col gap-4">
            <h1 className="m-0 font-heading text-heading">{item.title[lang]}</h1>
            <p className="m-0 text-body">{item.prompt[lang]}</p>
            {example ? (
              <div className="flex flex-col gap-1 rounded-(--radius-surface) bg-page p-4 font-mono text-sm">
                <p className="m-0 font-sans text-caption text-muted-foreground">{t("example")}</p>
                {example.stdin ? (
                  <span className="text-muted-foreground">
                    {tLesson("input")}: {example.stdin.replace(/\n$/, "").split("\n").join(" ⏎ ")}
                  </span>
                ) : null}
                <span className="whitespace-pre-wrap">→ {example.stdout}</span>
              </div>
            ) : null}
            <p className="m-0 text-caption text-muted-foreground">{t("hiddenTests")}</p>
          </section>
        )}

        <section className="flex min-w-0 flex-col gap-4">
          <CodeEditor
            aria-label={tLesson("codeEditor")}
            title={tLesson("exerciseFile")}
            value={code}
            onValueChange={change}
            onRun={run}
            disabled={sending}
            allowPaste={false}
            onPasteBlocked={() => setPasteRefused(true)}
            minLines={view.project ? 18 : 8}
            labels={{ keys: tLesson("editorKeys"), pasteBlocked: t("pasteOff") }}
            data-testid="exam-editor"
          >
            <RunBar>
              {python.state === "loading" && !view.aiProject ? (
                <PythonWarmup />
              ) : (
                <RunBarStatus data-testid="exam-paste-off" className={cn(pasteRefused && "text-foreground")}>
                  {t("pasteOff")}
                  {view.project && savedSeconds !== null ? (
                    <span data-testid="exam-saved">
                      {" · "}
                      {savedSeconds < 5 ? t("saved") : t("savedAgo", { seconds: savedSeconds })}
                    </span>
                  ) : null}
                </RunBarStatus>
              )}
              <RunBarActions>
                <Button
                  variant="secondary"
                  onClick={run}
                  disabled={(!view.aiProject && python.state !== "ready") || sending}
                  pending={running}
                  aria-keyshortcuts="Meta+Enter Control+Enter"
                  data-testid="exam-run"
                >
                  {t("run")}
                  <KbdGroup className="max-md:hidden">
                    <Kbd>{modKey}</Kbd>
                    <Kbd>↵</Kbd>
                  </KbdGroup>
                </Button>
                <Button
                  variant="brand"
                  pending={sending}
                  disabled={running}
                  onClick={() => onAnswer({ kind: "code", code })}
                  data-testid="exam-submit"
                >
                  {view.project ? t("submitProject") : t("submit")}
                </Button>
              </RunBarActions>
            </RunBar>
          </CodeEditor>
          <ProblemLine problem={problem} />
          {aiSpend ? <AiProjectBudget spend={aiSpend} notice={aiNotice} /> : null}
          {(python.state === "failed" && !view.aiProject) || runFailed ? (
            <p className="m-0 text-sm text-muted-foreground">{tLesson("pythonFailedTitle")}</p>
          ) : null}
          {output ? (
            <OutputConsole
              title={tLesson("output")}
              lines={output.lines}
              empty={tLesson("noOutput")}
              labels={{ stderr: tLesson("stderr") }}
              data-testid="exam-output"
            />
          ) : null}
        </section>
      </div>
    </main>
  );
}

/**
 * The AI project's model spend (#20): what this attempt has spent of its cap, and why a Run was stopped: the cap (or
 * the Runs' share of it) is reached, or the model service did not answer (nothing charged, try again).
 */
function AiProjectBudget({
  spend,
  notice,
}: {
  spend: NonNullable<ItemView["aiProject"]>;
  notice: "capReached" | "runCapReached" | "unavailable" | "limit" | null;
}) {
  const t = useTranslations("ExamAi");
  const tExam = useTranslations("Exam");
  const format = useFormatter();
  const euros = (value: number) => format.number(value, { style: "currency", currency: "EUR" });
  return (
    <div className="flex flex-col gap-2">
      <p className="m-0 text-caption text-muted-foreground" data-testid="exam-ai-budget">
        {t("budget", { spent: euros(spend.spentEur), cap: euros(spend.capEur) })} · {t("runOnServer")}
      </p>
      {notice ? (
        <p
          role="alert"
          className={cn(
            "m-0 rounded-(--radius-surface) p-3 text-sm",
            notice === "unavailable" ? "bg-warning-soft" : "bg-selected",
          )}
          data-testid={`exam-ai-${notice}`}
        >
          {notice === "limit" ? tExam("problem.limit") : t(notice, { runs: euros(spend.capEur * spend.runShare) })}
        </p>
      ) : null}
    </div>
  );
}

/** The current time, ticking every `everyMs` (null: not at all); null until mounted, so the server render matches. */
function useNow(everyMs: number | null) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (everyMs === null) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), everyMs);
    return () => window.clearInterval(id);
  }, [everyMs]);
  return now;
}

/** The parts asked, the ones before the project done (board E2 "Final project"). */
function PartSteps({ view }: { view: ItemView }) {
  const t = useTranslations("Exam");
  return (
    <nav aria-label={t("stepsLabel")}>
      <ol className="m-0 flex list-none flex-wrap gap-2 p-0" data-testid="exam-steps">
        {view.partsAsked.map((part, index) => {
          const current = index + 1 === view.partIndex;
          const done = index + 1 < view.partIndex;
          return (
            <li
              key={part}
              aria-current={current ? "step" : undefined}
              className={cn(
                "inline-flex items-center gap-1 rounded-(--radius-sm) px-3 py-1.5 font-label text-sm",
                current ? "bg-selected text-(--link)" : "text-muted-foreground",
                done && "bg-page",
              )}
            >
              {part === 4 ? t("stepProject") : t("stepPart", { part })}
              {done ? (
                <>
                  <span aria-hidden>✓</span>
                  <span className="sr-only">{t("handedIn")}</span>
                </>
              ) : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/**
 * The project's brief: paragraphs split by a blank line; one whose first line starts with `## ` is headed by the rest
 * of that line (@pylab/curriculum ExamForm.project).
 */
function Brief({ text }: { text: string }) {
  const paragraphs = text.split(/\n\s*\n/).map((paragraph) => {
    const [first = "", ...rest] = paragraph.split("\n");
    return first.startsWith("## ")
      ? { heading: first.slice(3).trim(), body: rest.join("\n") }
      : { heading: null, body: paragraph };
  });
  return (
    <div className="flex flex-col gap-3">
      {paragraphs.map((paragraph, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: the brief's paragraphs never move
        <div key={index} className="flex flex-col gap-1">
          {paragraph.heading ? <h2 className="m-0 font-label text-sm">{paragraph.heading}</h2> : null}
          <p className="m-0 whitespace-pre-line text-body">{paragraph.body}</p>
        </div>
      ))}
    </div>
  );
}

function forgetDraft(attemptId: string, itemId: string) {
  try {
    window.localStorage.removeItem(draftKey(attemptId, itemId));
  } catch {
    // Nothing to forget.
  }
}
