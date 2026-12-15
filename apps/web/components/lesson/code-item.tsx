"use client";

import { verdictOf } from "@pylab/feedback";
import type { PythonError } from "@pylab/sandbox";
import type { CheckOutcome } from "@pylab/services";
import { useTranslations } from "next-intl";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { checkCodeAction } from "@/app/[locale]/app/lesson/[id]/actions";
import { Button } from "@/components/ui/button";
import { CodeEditor, type CodeEditorHandle } from "@/components/ui/code-editor";
import { Icon } from "@/components/ui/icon";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { OutputConsole } from "@/components/ui/output-console";
import { RunBar, RunBarActions, RunBarStatus } from "@/components/ui/run-bar";
import { TestResult, TestResults } from "@/components/ui/test-results";
import { cn } from "@/lib/cn";
import { useModKey } from "@/lib/use-mod-key";
import { ErrorPanel } from "./error-panel";
import { queueCheck } from "./offline-queue";
import { type RunView, runCode } from "./run-code";
import type { CodeClientItem, LessonContext } from "./types";
import { PythonWarmup } from "./warmup";

const eyebrowClass = "m-0 font-mono text-caption uppercase tracking-[0.18em] text-muted-foreground";

type Checked = {
  outcome: CheckOutcome;
  /** What each visible test printed, from the browser run, for "got …". */
  received: Record<string, string>;
  error: PythonError | null;
  code: string;
  /** Checked offline in the browser: saved once the network is back (offline-queue.ts). */
  queued?: boolean;
};

export const draftKey = (itemId: string) => `pylab:draft:${itemId}`;

/**
 * A code item: the editor with Run and Check, the one-sentence feedback, the tests. Run shows the output; Check runs
 * the visible tests in the browser and, when the item has hidden tests, the server decides. Right only when every test
 * is green. The code is kept in this browser as it is typed, so a reload, a lost network or an expired session never
 * loses it.
 */
export function CodeItem({
  item,
  eyebrow,
  context,
  solved,
  solutionShown,
  onNext,
  nextLabel,
  moving,
}: {
  item: CodeClientItem;
  eyebrow: string;
  context: LessonContext;
  solved: boolean;
  solutionShown: boolean;
  onNext: () => void;
  nextLabel: string;
  moving: boolean;
}) {
  const t = useTranslations("Lesson");
  const modKey = useModKey();
  const { lang } = context;
  const editor = useRef<CodeEditorHandle>(null);
  const [code, setCode] = useState(item.starter);
  const [output, setOutput] = useState<RunView | null>(null);
  const [checked, setChecked] = useState<Checked | null>(null);
  const [busy, setBusy] = useState<"run" | "check" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const ready = context.serverMode || context.python.state === "ready";
  // Offline, Python in the browser still checks the visible tests; only the server can check hidden ones.
  const canCheck = context.online || (!context.serverMode && item.hiddenTests === 0);

  useEffect(() => {
    const saved = window.localStorage.getItem(draftKey(item.id));
    if (saved !== null) setCode(saved);
  }, [item.id]);

  const change = (value: string) => {
    setCode(value);
    try {
      window.localStorage.setItem(draftKey(item.id), value);
    } catch {
      // Storage full or off: the code stays in the editor.
    }
  };

  const firstInput = item.tests[0]?.stdin;

  const blankLeft = item.kind === "complete_line" && hasBlank(code);

  const run = async () => {
    if (!ready || busy) return;
    if (blankLeft) return setProblem(t("fillBlank"));
    setBusy("run");
    setProblem(null);
    const result = await runCode(context, code, firstInput, item.ai);
    setBusy(null);
    if (result === "session") return context.onSessionLost();
    if (typeof result === "string") return setProblem(t(result === "limit" ? "limitReached" : "runFailed"));
    setOutput(result);
  };

  const check = async () => {
    if (!ready || busy || !canCheck) return;
    if (blankLeft) return setProblem(t("fillBlank"));
    const offline = !context.online;
    setBusy("check");
    setProblem(null);
    let browser = null;
    const received: Record<string, string> = {};
    let error: PythonError | null = null;
    if (!context.serverMode) {
      try {
        const result = await context.python.run({
          code,
          cases: item.tests.map((test) => ({ name: test.name, stdin: test.stdin, stdout: test.stdout })),
          requires: [...item.requires],
          ai: item.ai.length ? [...item.ai] : undefined,
        });
        for (const test of result.tests) received[test.name] = test.stdout ?? "";
        error = result.error;
        const failing = result.tests.find((test) => test.errorType);
        if (!error && failing) {
          // A crash inside one case: run that input once more to get the traceback and the line.
          const again = await context.python.run({
            code,
            stdin: item.tests.find((test) => test.name === failing.name)?.stdin,
            ai: item.ai.length ? [...item.ai] : undefined,
          });
          error = again.error;
        }
        browser = {
          results: result.tests.map((test) => ({ name: test.name, passed: test.passed })),
          errorKind: result.status !== "ok" ? (result.error?.type ?? result.status) : (failing?.errorType ?? null),
          durationMs: result.durationMs,
          missing: result.missing,
        };
      } catch {
        browser = null;
      }
    }
    if (offline) {
      setBusy(null);
      if (!browser) return setProblem(t("checkFailed"));
      const run = browser;
      queueCheck({ learnerId: context.learnerId, lessonId: context.lessonId, itemId: item.id, code, browser: run });
      const tests = run.results.map((test) => ({
        name: test.name,
        passed: test.passed && !run.errorKind,
        hidden: false,
      }));
      const passedCount = tests.filter((test) => test.passed).length;
      const missing = run.missing ?? [];
      const local: CheckOutcome = {
        passed: !run.errorKind && passedCount === tests.length && tests.length > 0 && missing.length === 0,
        tests,
        passedCount,
        total: tests.length,
        missing,
        runner: "browser",
        server: null,
        newMilestones: [],
      };
      return setChecked({ outcome: local, received, error, code, queued: true });
    }
    const response = await checkCodeAction(context.lessonId, item.id, code, browser);
    setBusy(null);
    if (!response.ok) {
      if (response.error === "session") return context.onSessionLost();
      return setProblem(t(response.error === "limit" ? "limitReached" : "checkFailed"));
    }
    const outcome = response.value;
    if (outcome.server?.error) error = outcome.server.error;
    setChecked({ outcome, received, error, code });
    if (outcome.passed) context.onResolved(item.id);
    context.onMilestones(outcome.newMilestones);
  };

  const outcome = checked?.outcome ?? null;
  const verdict = outcome
    ? verdictOf({
        passedCount: outcome.passedCount,
        total: outcome.total,
        error: Boolean(checked?.error),
        missing: outcome.missing.length,
      })
    : null;
  const passed = verdict === "passed";
  const canMoveOn = passed || solved || solutionShown;
  const unsaved = checked ? checked.code !== code : code !== item.starter;
  const errorLine = (checked?.error ?? output?.error)?.line ?? null;

  const status = !ready ? null : !context.online && checked?.queued && !unsaved ? (
    <RunBarStatus className="text-warning" data-testid="check-queued">
      {t("checkQueued", { passed: checked.outcome.passedCount, total: checked.outcome.total })}
    </RunBarStatus>
  ) : !context.online && !canCheck ? (
    <RunBarStatus className="text-warning">{unsaved ? t("waitingNetworkUnsaved") : t("waitingNetwork")}</RunBarStatus>
  ) : outcome ? (
    <RunBarStatus tone={passed ? "success" : checked?.error ? "destructive" : "default"}>
      {passed
        ? t("testsAllPassed", { total: outcome.total })
        : checked?.error?.line
          ? t("errorAtLine", { line: checked.error.line })
          : t("testsPassed", { passed: outcome.passedCount, total: outcome.total })}
    </RunBarStatus>
  ) : (
    <RunBarStatus>
      {context.serverMode ? t("onServer") : t("testsCount", { total: item.tests.length + item.hiddenTests })}
    </RunBarStatus>
  );

  return (
    <>
      <section className="flex min-w-0 flex-col gap-4">
        <p className={eyebrowClass}>{eyebrow}</p>
        <h1 className="m-0 font-heading text-heading">{item.title[lang]}</h1>
        <p className="m-0 text-body">{item.prompt[lang]}</p>
        {item.tests.length > 0 ? (
          <div className="flex flex-col gap-2 rounded-(--radius-surface) bg-page p-4 font-mono text-sm">
            <p className="m-0 font-sans text-caption text-muted-foreground">{t("example")}</p>
            {item.tests.slice(0, 2).map((test) => (
              <div key={test.name} className="flex flex-col gap-1">
                {test.stdin ? (
                  <span className="text-muted-foreground">
                    {t("input")}: {test.stdin.replace(/\n$/, "").split("\n").join(" ⏎ ")}
                  </span>
                ) : null}
                <span className="whitespace-pre-wrap">→ {test.stdout}</span>
              </div>
            ))}
          </div>
        ) : null}
        {!passed ? (
          <Button
            variant="link"
            size="inline"
            className="w-fit text-start text-violet"
            onClick={() => context.askTutor({ kind: "hint", itemId: item.id, code })}
            data-testid="ask-hint"
          >
            {t("stuck")}
          </Button>
        ) : null}
      </section>

      <section className="flex min-w-0 flex-col gap-4">
        <CodeEditor
          ref={editor}
          aria-label={t("codeEditor")}
          title={t("exerciseFile")}
          value={code}
          onValueChange={(value) => change(value)}
          onRun={run}
          errorLine={errorLine}
          disabled={!ready}
          minLines={4}
          labels={{ keys: t("editorKeys"), pasteBlocked: t("pasteBlocked") }}
        >
          <RunBar tone={passed ? "success" : "default"}>
            {ready ? status : <PythonWarmup />}
            <RunBarActions>
              {passed || (canMoveOn && !outcome) ? (
                <Button
                  variant="brand"
                  onClick={onNext}
                  pending={moving}
                  disabled={!context.online}
                  data-testid="next-step"
                >
                  {nextLabel}
                </Button>
              ) : (
                <>
                  <Button
                    variant="secondary"
                    onClick={run}
                    disabled={!ready}
                    pending={busy === "run"}
                    aria-keyshortcuts="Meta+Enter Control+Enter"
                    data-testid="run"
                  >
                    {t("run")}
                    <KbdGroup className="max-md:hidden">
                      <Kbd>{modKey}</Kbd>
                      <Kbd>↵</Kbd>
                    </KbdGroup>
                  </Button>
                  <Button
                    variant={solutionShown ? "secondary" : "brand"}
                    onClick={check}
                    disabled={!ready || !canCheck}
                    pending={busy === "check"}
                    data-testid="check"
                  >
                    {t("checkButton")}
                  </Button>
                  {/* Seen the solution: they may still try, or move on. */}
                  {solutionShown ? (
                    <Button
                      variant="brand"
                      onClick={onNext}
                      pending={moving}
                      disabled={!context.online}
                      data-testid="next-step"
                    >
                      {nextLabel}
                    </Button>
                  ) : null}
                </>
              )}
            </RunBarActions>
          </RunBar>
        </CodeEditor>

        {problem ? (
          <p role="alert" className="m-0 text-sm text-destructive">
            {problem}
          </p>
        ) : null}

        {checked?.error ? (
          <ErrorPanel
            error={checked.error}
            lang={lang}
            onLineSelect={(line) => editor.current?.goToLine(line)}
            onAskTutor={() =>
              context.askTutor({
                kind: "explain",
                itemId: item.id,
                code: checked.code,
                error: {
                  type: checked.error?.type ?? "",
                  message: checked.error?.message ?? "",
                  line: checked.error?.line ?? null,
                  traceback: checked.error?.traceback ?? "",
                },
              })
            }
          />
        ) : verdict ? (
          <div
            role="status"
            data-testid="verdict"
            data-verdict={verdict}
            className={cn(
              "flex items-start gap-3 rounded-(--radius-surface) p-4",
              passed ? "bg-success-soft" : "bg-destructive-soft",
            )}
          >
            <span
              className={cn(
                "grid size-6 flex-none place-items-center rounded-full [--icon-size:14px]",
                passed ? "bg-success text-success-foreground" : "bg-destructive text-destructive-foreground",
              )}
            >
              <Icon name={passed ? "check" : "circle-alert"} />
            </span>
            <p className="m-0">
              <b className={passed ? "text-success" : "text-destructive"}>{t(`verdict.${verdict}.title`)}</b>{" "}
              {t(`verdict.${verdict}.text`, {
                passed: outcome?.passedCount ?? 0,
                total: outcome?.total ?? 0,
                constructs: (outcome?.missing ?? [])
                  .map((name) => (t.has(`construct.${name}`) ? t(`construct.${name}`) : name))
                  .join(", "),
              })}
            </p>
          </div>
        ) : null}

        {solutionShown && !passed ? (
          <p className="m-0 rounded-(--radius-surface) bg-warning-soft p-3 text-sm">{t("solutionShownNote")}</p>
        ) : null}

        {output && !checked ? (
          <>
            <OutputConsole
              title={t("output")}
              lines={output.lines}
              empty={t("noOutput")}
              labels={{ stderr: t("stderr") }}
              data-testid="output"
            />
            {output.error ? (
              <ErrorPanel error={output.error} lang={lang} onLineSelect={(line) => editor.current?.goToLine(line)} />
            ) : null}
          </>
        ) : null}

        <TestResults title={t("tests")} data-testid="tests">
          {item.tests.map((test, position) => {
            const result = outcome?.tests.find((entry) => !entry.hidden && entry.name === test.name);
            return (
              <TestResult
                key={test.name}
                style={{ "--tick-i": position } as CSSProperties}
                status={result ? (result.passed ? "passed" : "failed") : "pending"}
                name={testLabel(test)}
                expected={test.stdout}
                received={
                  checked && test.name in checked.received ? checked.received[test.name] || t("nothing") : undefined
                }
                labels={testLabels(t)}
              />
            );
          })}
          {Array.from({ length: item.hiddenTests }, (_, index) => {
            // Hidden tests have no name of their own: their place is their identity.
            const hidden = outcome?.tests.filter((entry) => entry.hidden)[index];
            return (
              <TestResult
                // biome-ignore lint/suspicious/noArrayIndexKey: hidden tests are known only by their place.
                key={`hidden-${index}`}
                hidden
                number={item.tests.length + index + 1}
                status={hidden ? (hidden.passed ? "passed" : "failed") : "pending"}
                labels={testLabels(t)}
              />
            );
          })}
        </TestResults>
      </section>
    </>
  );
}

/** The blank of a `complete_line` item, still alone on its line. */
function hasBlank(code: string): boolean {
  return code.split("\n").some((line) => line.trim() === "____");
}

/** A test in plain words: what goes in, then what is expected (`3 ⏎ 4 → 7`). The internal test name stays internal. */
function testLabel(test: { stdin?: string; stdout: string }): string {
  const flat = (text: string) => text.replace(/\n+$/, "").split("\n").join(" ⏎ ");
  const expected = flat(test.stdout) || "∅";
  return test.stdin ? `${flat(test.stdin)} → ${expected}` : `→ ${expected}`;
}

function testLabels(t: ReturnType<typeof useTranslations<"Lesson">>) {
  return {
    passed: t("testPassed"),
    failed: t("testFailed"),
    pending: t("testPending"),
    expected: t("expected"),
    received: t("received"),
    hidden: (number: number) => t("hiddenTest", { number }),
  };
}
