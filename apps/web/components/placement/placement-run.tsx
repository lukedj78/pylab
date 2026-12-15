"use client";

import type { PlacementView } from "@pylab/services";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { answerPlacementAction, type PlacementActionResult } from "@/app/[locale]/app/placement/actions";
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
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { RunBar, RunBarActions, RunBarStatus } from "@/components/ui/run-bar";
import { renameTracebackFile } from "@/components/ui/traceback-parse";
import { Link, useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { useModKey } from "@/lib/use-mod-key";

type ItemView = Extract<PlacementView, { kind: "item" }>;
type Problem = "failed" | "stale" | "limit" | "offline" | null;
type Answer = { kind: "choice"; choice: number } | { kind: "skip" } | { kind: "code"; code: string };

const eyebrowClass = "m-0 font-mono text-caption uppercase tracking-[0.18em] text-muted-foreground";

const draftKey = (attemptId: string, itemId: string) => `pylab:placement:${attemptId}:${itemId}`;

/**
 * The placement test under way (B2/B3): one item at a time, never right or wrong. Each answer goes to the server,
 * which picks the next item; the page then reloads it. Pause is just leaving: the next visit asks the same item.
 */
export function PlacementRun({ view, lang }: { view: ItemView; lang: Lang }) {
  const t = useTranslations("Placement");
  const router = useRouter();
  const online = useOnline();
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<Problem>(null);
  const [sessionLost, setSessionLost] = useState(false);
  const skill = t(`skills.${view.skill}.title`);
  const percent = Math.round(((view.number - 1) / view.total) * 100);

  const send = async (answer: Answer) => {
    if (sending) return;
    if (!online) return setProblem("offline");
    setSending(true);
    setProblem(null);
    let result: PlacementActionResult;
    try {
      result = await answerPlacementAction({ attemptId: view.attemptId, itemId: view.item.id, ...answer });
    } catch {
      result = { ok: false, error: "failed" };
    }
    if (result.ok) {
      if (answer.kind === "code") forgetDraft(view.attemptId, view.item.id);
      if (result.done) router.replace("/app/placement/result");
      else router.refresh();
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
          <div className="mx-auto flex w-full max-w-[520px] min-w-0 flex-col gap-1">
            <p className="m-0 flex justify-between gap-3 text-sm">
              <span className="truncate">{t("headerSection", { skill })}</span>
              <span className="font-mono text-muted-foreground" data-testid="placement-count">
                {view.number}/{view.total}
              </span>
            </p>
            <Progress value={percent} aria-label={t("progress")} className="[--progress-thickness:6px]" />
          </div>
          <Link
            href="/app/placement"
            className="text-sm text-foreground no-underline hover:underline"
            data-testid="placement-pause"
          >
            {t("pause")}
          </Link>
        </div>
      </header>

      <SessionExpiredDialog open={sessionLost} onSignedIn={() => setSessionLost(false)} />

      {closed ? (
        <ClosedQuestion
          key={item.id}
          item={item}
          number={view.number}
          lang={lang}
          sending={sending}
          problem={problem}
          onAnswer={send}
        />
      ) : (
        <CodeQuestion
          key={item.id}
          item={item}
          attemptId={view.attemptId}
          eyebrow={t("questionSkill", { number: view.number, skill })}
          lang={lang}
          sending={sending}
          problem={problem}
          onAnswer={send}
        />
      )}
    </div>
  );
}

function ProblemLine({ problem }: { problem: Problem }) {
  const t = useTranslations("Placement");
  const tLesson = useTranslations("Lesson");
  if (!problem) return null;
  const text = problem === "offline" ? tLesson("offlineTitle") : t(problem);
  return (
    <p
      role={problem === "stale" ? "status" : "alert"}
      className={cn("m-0 text-sm", problem === "stale" ? "text-muted-foreground" : "text-destructive")}
      data-testid="placement-problem"
    >
      {text}
    </p>
  );
}

/** B2: a closed item. The prompt is the heading; "I don't know" counts as wrong, without guessing. */
function ClosedQuestion({
  item,
  number,
  lang,
  sending,
  problem,
  onAnswer,
}: {
  item: ClosedClientItem;
  number: number;
  lang: Lang;
  sending: boolean;
  problem: Problem;
  onAnswer: (answer: Answer) => void;
}) {
  const t = useTranslations("Placement");
  const tLesson = useTranslations("Lesson");
  const [choice, setChoice] = useState<string | null>(null);
  const options = item.options.map((option) => (typeof option === "string" ? option : option[lang]));
  return (
    <main className="mx-auto flex w-full max-w-[640px] flex-col gap-4 px-(--page-gutter) py-12 max-md:py-6">
      <p className={eyebrowClass}>{t("question", { number })}</p>
      <h1 className="m-0 font-heading text-heading" id="placement-prompt">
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
        aria-labelledby="placement-prompt"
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
      <div className="flex items-center justify-between gap-3">
        <Button
          variant="link"
          size="inline"
          className="text-sm text-muted-foreground"
          disabled={sending}
          onClick={() => onAnswer({ kind: "skip" })}
          data-testid="placement-dont-know"
        >
          {t("dontKnow")}
        </Button>
        <Button
          variant="brand"
          disabled={choice === null}
          pending={sending}
          onClick={() => choice !== null && onAnswer({ kind: "choice", choice: Number(choice) })}
          data-testid="placement-confirm"
        >
          {t("confirm")}
        </Button>
      </div>
    </main>
  );
}

/**
 * B3: a code item. Run tries it in the browser (Pyodide) on the example as often as they like; Hand in sends it to
 * the server, which runs every test, hidden ones included. No tutor, no test results: only "the tests are hidden".
 */
function CodeQuestion({
  item,
  attemptId,
  eyebrow,
  lang,
  sending,
  problem,
  onAnswer,
}: {
  item: CodeClientItem;
  attemptId: string;
  eyebrow: string;
  lang: Lang;
  sending: boolean;
  problem: Problem;
  onAnswer: (answer: Answer) => void;
}) {
  const t = useTranslations("Placement");
  const tLesson = useTranslations("Lesson");
  const modKey = useModKey();
  const python = usePython();
  const [code, setCode] = useState(item.starter);
  const [output, setOutput] = useState<RunView | null>(null);
  const [running, setRunning] = useState(false);
  const [runFailed, setRunFailed] = useState(false);
  const example = item.tests[0];

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(draftKey(attemptId, item.id));
      if (saved !== null) setCode(saved);
    } catch {
      // Storage off: the starter stays.
    }
  }, [attemptId, item.id]);

  const change = (value: string) => {
    setCode(value);
    try {
      window.localStorage.setItem(draftKey(attemptId, item.id), value);
    } catch {
      // Storage full or off: the code stays in the editor.
    }
  };

  const run = async () => {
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
    <main className="mx-auto grid w-full max-w-[1100px] gap-8 px-(--page-gutter) py-10 max-md:gap-5 max-md:py-6 md:grid-cols-[minmax(0,400px)_minmax(0,1fr)]">
      <section className="flex min-w-0 flex-col gap-4">
        <p className={eyebrowClass}>{eyebrow}</p>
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
        <p className="m-0 text-caption text-muted-foreground">{t("noTutor")}</p>
      </section>

      <section className="flex min-w-0 flex-col gap-4">
        <CodeEditor
          aria-label={tLesson("codeEditor")}
          title={tLesson("exerciseFile")}
          value={code}
          onValueChange={change}
          onRun={run}
          disabled={sending}
          minLines={6}
          labels={{ keys: tLesson("editorKeys"), pasteBlocked: tLesson("pasteBlocked") }}
        >
          <RunBar>
            {python.state === "loading" ? (
              <PythonWarmup />
            ) : (
              <RunBarStatus data-testid="placement-hidden-tests">{t("hiddenTests")}</RunBarStatus>
            )}
            <RunBarActions>
              <Button
                variant="secondary"
                onClick={run}
                disabled={python.state !== "ready" || sending}
                pending={running}
                aria-keyshortcuts="Meta+Enter Control+Enter"
                data-testid="placement-run"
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
                data-testid="placement-submit"
              >
                {t("submit")}
              </Button>
            </RunBarActions>
          </RunBar>
        </CodeEditor>
        <ProblemLine problem={problem} />
        {/* At the day's cap of server runs, the item can still be passed over, as "I don't know". */}
        {problem === "limit" ? (
          <Button
            variant="link"
            size="inline"
            className="w-fit text-sm text-muted-foreground"
            disabled={sending}
            onClick={() => onAnswer({ kind: "skip" })}
            data-testid="placement-dont-know"
          >
            {t("dontKnow")}
          </Button>
        ) : null}
        {python.state === "failed" || runFailed ? (
          <p className="m-0 text-sm text-muted-foreground">{tLesson("pythonFailedTitle")}</p>
        ) : null}
        {output ? (
          <OutputConsole
            title={tLesson("output")}
            lines={output.lines}
            empty={tLesson("noOutput")}
            labels={{ stderr: tLesson("stderr") }}
            data-testid="placement-output"
          />
        ) : null}
      </section>
    </main>
  );
}

function forgetDraft(attemptId: string, itemId: string) {
  try {
    window.localStorage.removeItem(draftKey(attemptId, itemId));
  } catch {
    // Nothing to forget.
  }
}
