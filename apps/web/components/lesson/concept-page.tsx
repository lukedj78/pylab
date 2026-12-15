"use client";

import type { LessonView } from "@pylab/services";
import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CodeEditor, type CodeEditorHandle } from "@/components/ui/code-editor";
import { Icon } from "@/components/ui/icon";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { OutputConsole } from "@/components/ui/output-console";
import { RunBar, RunBarActions, RunBarStatus } from "@/components/ui/run-bar";
import { useModKey } from "@/lib/use-mod-key";
import { ErrorPanel } from "./error-panel";
import { type RunView, runCode } from "./run-code";
import type { LessonContext } from "./types";
import { PythonWarmup } from "./warmup";

const eyebrow = "m-0 font-mono text-caption uppercase tracking-[0.18em] text-muted-foreground";

/** The concept page: the idea in a few lines, "in short", and the example to run and change. */
export function ConceptPage({
  view,
  context,
  onNext,
  nextLabel,
  moving,
}: {
  view: LessonView;
  context: LessonContext;
  onNext: () => void;
  nextLabel: string;
  moving: boolean;
}) {
  const t = useTranslations("Lesson");
  const modKey = useModKey();
  const { lang } = context;
  const example = view.concept.example;
  const editor = useRef<CodeEditorHandle>(null);
  const [code, setCode] = useState(example?.code ?? "");
  const [output, setOutput] = useState<RunView | null>(null);
  const [running, setRunning] = useState(false);
  const ready = context.serverMode || context.python.state === "ready";

  const run = async () => {
    if (!ready || running) return;
    setRunning(true);
    const result = await runCode(context, code, example?.stdin, example?.ai);
    setRunning(false);
    if (result === "session") return context.onSessionLost();
    if (typeof result === "string") {
      setOutput({
        lines: [{ id: "x", stream: "stderr", text: t(result === "limit" ? "limitReached" : "runFailed") }],
        error: null,
        stopped: null,
      });
      return;
    }
    setOutput(result);
  };

  return (
    <>
      <section className="flex min-w-0 flex-col gap-4">
        <p className={eyebrow}>{view.project ? t("projectEyebrow") : t("conceptEyebrow")}</p>
        <h1 className="m-0 font-heading text-heading">{view.title[lang]}</h1>
        <p className="m-0 leading-body">{view.concept.text[lang]}</p>
        {!view.project ? (
          <Card size="sm" className="gap-1.5">
            <p className={eyebrow}>{t("inShort")}</p>
            <p className="m-0">{view.remember[lang]}</p>
          </Card>
        ) : null}
      </section>
      <section className="flex min-w-0 flex-col gap-4">
        {example ? (
          <>
            <CodeEditor
              ref={editor}
              aria-label={t("exampleEditor")}
              title={t("exampleFile")}
              value={code}
              onValueChange={(value) => setCode(value)}
              onRun={run}
              errorLine={output?.error?.line ?? null}
              disabled={!ready}
              minLines={3}
              labels={{ keys: t("editorKeys"), pasteBlocked: t("pasteBlocked") }}
            >
              <RunBar>
                {ready ? (
                  <RunBarStatus>{context.serverMode ? t("onServer") : t("editable")}</RunBarStatus>
                ) : (
                  <PythonWarmup />
                )}
                <RunBarActions>
                  <Button
                    variant="brand"
                    onClick={run}
                    disabled={!ready}
                    pending={running}
                    aria-keyshortcuts="Meta+Enter Control+Enter"
                  >
                    <Icon name="play" />
                    {t("run")}
                    <KbdGroup className="max-md:hidden">
                      <Kbd>{modKey}</Kbd>
                      <Kbd>↵</Kbd>
                    </KbdGroup>
                  </Button>
                </RunBarActions>
              </RunBar>
            </CodeEditor>
            {output ? (
              <OutputConsole
                title={t("output")}
                lines={output.lines}
                empty={t("noOutput")}
                labels={{ stderr: t("stderr") }}
                data-testid="output"
              />
            ) : null}
            {output?.error ? (
              <ErrorPanel error={output.error} lang={lang} onLineSelect={(line) => editor.current?.goToLine(line)} />
            ) : null}
          </>
        ) : null}
        <div className="flex justify-end">
          <Button variant="brand" onClick={onNext} pending={moving} data-testid="next-step">
            {nextLabel}
          </Button>
        </div>
      </section>
    </>
  );
}
