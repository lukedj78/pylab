"use client";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { CodeDiff } from "@/components/ui/code-diff";
import { CodeEditor, type CodeEditorHandle } from "@/components/ui/code-editor";
import { Icon } from "@/components/ui/icon";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { OutputConsole } from "@/components/ui/output-console";
import { RunBar, RunBarActions, RunBarStatus } from "@/components/ui/run-bar";
import { TestResult, TestResults, TestResultsPassed } from "@/components/ui/test-results";
import { Traceback } from "@/components/ui/traceback";

const start = `def somma_pari(numeri):
    totale = 0
    for n in numeri:
        if n % 2 == 1:
            totale += n
    return totale
`;

const solution = start.replace("== 1", "== 0");

const traceback = `Traceback (most recent call last):
  File "<exec>", line 8, in <module>
    print(somma_pari([1, "4", 2]))
          ^^^^^^^^^^^^^^^^^^^^^^^
  File "<exec>", line 4, in somma_pari
    if n % 2 == 0:
       ~~^~~
TypeError: not all arguments converted during string formatting`;

type Outcome = "idle" | "failed" | "passed";

/** The code kit on the PyLab theme, for /dev. The run is scripted: the sandbox wires in with the lesson flow. */
export function CodeShowcase() {
  const t = useTranslations("DevCode");
  const editor = useRef<CodeEditorHandle>(null);
  const [code, setCode] = useState(start);
  const [outcome, setOutcome] = useState<Outcome>("idle");
  const [errorLine, setErrorLine] = useState<number | null>(null);

  const testLabels = {
    passed: t("passed"),
    failed: t("failed"),
    pending: t("pending"),
    expected: t("expected"),
    received: t("received"),
    hidden: (number: number) => t("hidden", { number }),
  };

  const run = () => {
    const passed = /%\s*2\s*==\s*0/.test(code);
    setOutcome(passed ? "passed" : "failed");
    setErrorLine(passed ? null : 4);
  };
  const reset = () => {
    setCode(start);
    setOutcome("idle");
    setErrorLine(null);
    editor.current?.focus();
  };

  const status =
    outcome === "idle" ? t("notRun") : t("status", { passed: outcome === "passed" ? 4 : 2, total: 4, ms: 42 });

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="flex flex-col gap-4">
        <CodeEditor
          ref={editor}
          aria-label={t("editor")}
          title="esercizio_1.py"
          value={code}
          onValueChange={(next) => setCode(next)}
          onRun={run}
          errorLine={errorLine}
          labels={{ keys: t("keys"), pasteBlocked: t("pasteBlocked") }}
        >
          <RunBar tone={outcome === "passed" ? "success" : "default"}>
            <RunBarStatus tone={outcome === "passed" ? "success" : "default"}>{status}</RunBarStatus>
            <RunBarActions>
              <Button variant="ghost" size="sm" onClick={reset}>
                <Icon name="rotate-ccw" />
                {t("reset")}
              </Button>
              <Button variant="brand" size="sm" onClick={run} aria-keyshortcuts="Meta+Enter Control+Enter">
                <Icon name="play" />
                {t("run")}
                <KbdGroup>
                  <Kbd>⌘</Kbd>
                  <Kbd>↵</Kbd>
                </KbdGroup>
              </Button>
            </RunBarActions>
          </RunBar>
        </CodeEditor>
        {outcome === "passed" ? (
          <TestResultsPassed
            title={t("allPassed")}
            action={
              <Button variant="brand" size="sm">
                {t("next")}
              </Button>
            }
          >
            {t("allPassedTime", { total: 4, ms: 42 })}
          </TestResultsPassed>
        ) : null}
        <TestResults title={t("tests")}>
          <TestResult
            status={outcome === "idle" ? "pending" : "passed"}
            name="somma_pari([]) → 0"
            labels={testLabels}
          />
          <TestResult
            status={outcome === "idle" ? "pending" : outcome}
            name="somma_pari([1, 2, 3, 4]) → 6"
            received="4"
            labels={testLabels}
          />
          <TestResult status={outcome === "idle" ? "pending" : outcome} hidden number={3} labels={testLabels} />
          <TestResult
            status={outcome === "idle" ? "pending" : "passed"}
            name="somma_pari([7, 9]) → 0"
            labels={testLabels}
          />
        </TestResults>
        <CodeEditor
          aria-label={t("readOnly")}
          title="soluzione.py"
          defaultValue={solution}
          readOnly
          minLines={3}
          maxLines={8}
          labels={{ keys: t("keys"), pasteBlocked: t("pasteBlocked") }}
        />
        <CodeEditor
          aria-label={t("exam")}
          title="esame.py"
          defaultValue="# incolla disattivato"
          allowPaste={false}
          disabled
          minLines={2}
          labels={{ keys: t("keys"), pasteBlocked: t("pasteBlocked") }}
        />
      </div>
      <div className="flex flex-col gap-4">
        <OutputConsole
          title={t("output")}
          labels={{ stderr: t("stderr") }}
          lines={[
            { id: "1", stream: "stdout", text: "6" },
            { id: "2", stream: "stdout", text: "0" },
            { id: "3", stream: "stderr", text: "DeprecationWarning: …" },
          ]}
        />
        <Traceback
          traceback={traceback}
          onLineSelect={(line) => {
            setErrorLine(line);
            editor.current?.goToLine(line);
          }}
          onExplain={() => {}}
          labels={{
            frame: (frame) =>
              frame.name ? t("frame", { line: frame.line, name: frame.name }) : t("frameLine", { line: frame.line }),
            goTo: t("goTo"),
            explain: t("explain"),
            showRaw: t("showRaw"),
            hideRaw: t("hideRaw"),
            hiddenFrames: (count) => t("hiddenFrames", { count }),
          }}
        />
        <CodeDiff
          before={start}
          after={solution}
          beforeTitle={t("yourCode")}
          afterTitle={t("solution")}
          labels={{ removed: t("removed"), added: t("added") }}
        />
      </div>
    </div>
  );
}
