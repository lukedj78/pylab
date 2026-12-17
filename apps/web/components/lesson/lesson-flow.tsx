"use client";

import type { LessonView, ModuleDone } from "@pylab/services";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  advanceAction,
  checkCodeAction,
  moduleDoneAction,
  openLessonAction,
} from "@/app/[locale]/app/lesson/[id]/actions";
import { PylabMark } from "@/components/app/pylab-mark";
import { MilestoneToast } from "@/components/milestones/milestone-toast";
import { SessionExpiredDialog } from "@/components/pylab/session-expired-dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CodeBlock, CodeBlockContent } from "@/components/ui/code-block";
import { Icon } from "@/components/ui/icon";
import { Progress } from "@/components/ui/progress";
import { Link, useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { ClosedItem } from "./closed-item";
import { CodeItem } from "./code-item";
import { ConceptPage } from "./concept-page";
import { DocLinks } from "./doc-links";
import { ModuleDoneScreen } from "./module-done";
import { announceConfirmed, flushChecks } from "./offline-queue";
import { TutorDrawer } from "./tutor-drawer";
import type { Lang, LessonContext, TutorRequest } from "./types";
import { useOnline, usePython } from "./use-python";

/**
 * The lesson page (C2): the header with the place, the progress and the Tutor button; the outline and the concept on
 * the left (260px), the task in the middle (400px), the editor, the one-sentence feedback and the tests on the right.
 * On a phone everything is one column and the outline becomes a row of chips. Linear: a page opens once the one
 * before it is done; going back is always possible.
 */
export function LessonFlow({ view, learnerId, lang }: { view: LessonView; learnerId: string; lang: Lang }) {
  const t = useTranslations("Lesson");
  const python = usePython();
  const router = useRouter();
  const online = useOnline();
  const pages = view.pages;
  const [reached, setReached] = useState(view.progress.step);
  const [current, setCurrent] = useState(view.progress.completed ? 0 : view.progress.step);
  const [resolved, setResolved] = useState(() => new Set(view.progress.resolved));
  const [solutionShown, setSolutionShown] = useState(() => new Set(view.progress.solutionShown));
  const [completed, setCompleted] = useState(view.progress.completed);
  const [finished, setFinished] = useState(false);
  const [serverMode, setServerMode] = useState(false);
  const [moving, setMoving] = useState(false);
  const [sessionLost, setSessionLost] = useState(false);
  const [tutor, setTutor] = useState<TutorRequest | null>(null);
  const [tutorOpen, setTutorOpen] = useState(false);
  const [toastKeys, setToastKeys] = useState<string[]>([]);
  /** The end of a module (G4), when the step just finished closed one. */
  const [moduleDone, setModuleDone] = useState<{ done: ModuleDone; milestones: readonly string[] } | null>(null);

  // Checks made offline are saved once the network is back, on opening the page (those left from before) and after
  // signing back in.
  const [signedInAgain, setSignedInAgain] = useState(0);
  useEffect(() => {
    if (!online) return;
    void signedInAgain;
    let live = true;
    void flushChecks(learnerId, async (check) => {
      const result = await checkCodeAction(check.lessonId, check.itemId, check.code, check.browser).catch(() => null);
      if (!result) return "stop";
      if (!result.ok) {
        if (result.error === "session") {
          if (live) setSessionLost(true);
          return "stop";
        }
        // Refused: the server will never take this one (an item no longer in the lesson…), so it is dropped. A
        // failure or the daily cap: kept for the next time, the others still go. Either way the preview on screen
        // learns that no answer came.
        announceConfirmed({
          itemId: check.itemId,
          code: check.code,
          outcome: null,
          error: result.error === "limit" ? "limit" : "failed",
        });
        return result.error === "refused" ? "saved" : "skip";
      }
      announceConfirmed({ itemId: check.itemId, code: check.code, outcome: result.value, error: null });
      if (live && result.value.passed && check.lessonId === view.id) {
        setResolved((set) => new Set(set).add(check.itemId));
      }
      return "saved";
    });
    return () => {
      live = false;
    };
  }, [online, view.id, learnerId, signedInAgain]);

  // A lesson of the AI track on screen opens the track (#13, #21). Here and not on the server's render: a link's
  // prefetch draws the page without the learner opening it. Best effort: a failure only delays the moment.
  useEffect(() => {
    if (view.track !== "ai") return;
    void openLessonAction(view.id).catch(() => null);
  }, [view.id, view.track]);

  const page = pages[current];
  const itemPages = pages.filter((entry) => entry.kind === "item");

  const isDone = useCallback(
    (index: number) => {
      const entry = pages[index];
      if (!entry) return false;
      if (entry.kind === "concept") return reached > 0 || completed;
      return resolved.has(entry.item.id) || solutionShown.has(entry.item.id);
    },
    [pages, reached, completed, resolved, solutionShown],
  );

  const goTo = async (index: number) => {
    if (index <= reached || completed) {
      setCurrent(Math.min(index, pages.length - 1));
      setFinished(false);
      if (index < pages.length) return;
    }
    setMoving(true);
    try {
      await advance(index);
    } finally {
      setMoving(false);
    }
  };

  /** The one step forward; `moving` stays on until it is over, so a second click cannot fire a second one. */
  const advance = async (index: number) => {
    const result = await advanceAction(view.id, index).catch(() => null);
    // No network (the request never reached the server): stay on this page.
    if (!result) return;
    if (!result.ok) {
      if (result.error === "session") setSessionLost(true);
      return;
    }
    if (result.value.completed && index >= pages.length) {
      const earned = result.value.newMilestones;
      // The mini-project closes its module: the end of the module (G4) tells the new milestone itself, with no toast.
      const closing = view.project ? await moduleDoneAction(view.id).catch(() => null) : null;
      if (closing?.ok && closing.value) setModuleDone({ done: closing.value, milestones: earned });
      else if (view.project) {
        if (earned.length > 0) setToastKeys((keys) => [...keys, ...earned]);
      } else {
        // The end of a lesson is its own page (C5); the milestones it earned go along as a toast there.
        setCompleted(true);
        setFinished(true);
        const query = earned.length > 0 ? `?earned=${earned.join(",")}` : "";
        router.push(`/app/lesson/${view.id}/done${query}`);
        return;
      }
      setCompleted(true);
      setFinished(true);
      return;
    }
    setReached((value) => Math.max(value, result.value.step));
    setCurrent(result.value.step);
  };

  const context: LessonContext = useMemo(
    () => ({
      lessonId: view.id,
      learnerId,
      lang,
      python,
      online,
      serverMode,
      onSessionLost: () => setSessionLost(true),
      onResolved: (itemId: string) => setResolved((set) => new Set(set).add(itemId)),
      onMilestones: (keys: readonly string[]) => {
        if (keys.length > 0) setToastKeys((current) => [...current, ...keys]);
      },
      onSolutionShown: (itemId: string) => setSolutionShown((set) => new Set(set).add(itemId)),
      askTutor: (request: TutorRequest) => {
        setTutor(request);
        setTutorOpen(true);
      },
    }),
    [view.id, learnerId, lang, python, online, serverMode],
  );

  // Async and threaded code (#163) runs on the server only: its page runs as in server mode, without Pyodide.
  const pageOnServer =
    page?.kind === "item"
      ? "serverOnly" in page.item && page.item.serverOnly
      : page?.kind === "concept" && view.concept.example?.runner === "server";
  const pageContext = useMemo(
    () => (pageOnServer && !context.serverMode ? { ...context, serverMode: true } : context),
    [context, pageOnServer],
  );

  const next = () => void goTo(current + 1);
  const nextLabel =
    current + 1 >= pages.length
      ? t("finish")
      : pages[current + 1]?.kind === "item"
        ? pageLabel(pages[current + 1], t)
        : t("next");

  const stepLabel = (index: number) => pageLabel(pages[index], t);
  const percent = finished || completed ? 100 : Math.round((current / pages.length) * 100);

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="sticky top-0 z-20 border-b border-halo bg-background">
        <div className="flex h-14 items-center gap-4 px-6 max-md:gap-3 max-md:px-4">
          <Link
            href="/app"
            aria-label={t("close")}
            className={cn(buttonClass({ variant: "ghost", size: "icon-sm" }), "md:hidden")}
          >
            <Icon name="x" />
          </Link>
          <Link href="/app" className="no-underline max-md:hidden" aria-label={t("home")}>
            <PylabMark />
          </Link>
          <nav aria-label={t("breadcrumb")} className="flex min-w-0 items-center gap-3 text-sm max-md:hidden">
            <span aria-hidden className="text-muted-foreground">
              /
            </span>
            <span className="truncate text-muted-foreground">{view.module.title[lang]}</span>
            <span aria-hidden className="text-muted-foreground">
              /
            </span>
            <span className="truncate font-label">
              {view.project
                ? view.title[lang]
                : t("lessonTitle", { position: view.module.position, title: view.title[lang] })}
            </span>
          </nav>
          <div className="min-w-0 flex-1 md:hidden">
            <p className="m-0 truncate text-sm font-label">
              {t("lessonShort", { position: view.module.position })} · {stepLabel(current)}
            </p>
            <Progress
              value={percent}
              aria-label={t("progress")}
              className="lesson-progress [--progress-thickness:5px]"
            />
          </div>
          <div className="ms-auto flex items-center gap-4 max-md:hidden">
            <span className="font-mono text-sm text-muted-foreground">
              {t("stepOf", { step: Math.min(current + 1, pages.length), total: pages.length })}
            </span>
            <Progress
              value={percent}
              aria-label={t("progress")}
              className="lesson-progress w-36 [--progress-thickness:6px]"
            />
          </div>
          <Button
            variant="brand-soft"
            size="sm"
            className="bg-violet-soft text-violet max-md:size-9 max-md:px-0"
            aria-expanded={tutorOpen}
            aria-controls="tutor-drawer"
            onClick={() => setTutorOpen((open) => !open)}
            data-testid="tutor-toggle"
          >
            <Icon name="message-square" />
            <span className="max-md:sr-only">{t("tutor")}</span>
          </Button>
          <Link href="/app" className="text-sm text-foreground no-underline hover:underline max-md:hidden">
            {t("exit")}
          </Link>
        </div>
      </header>

      {!online ? (
        <div role="status" className="border-b border-halo bg-warning-soft px-6 py-2.5 text-sm">
          <b className="text-warning">{t("offlineTitle")}</b> {t("offlineText")}
        </div>
      ) : null}

      {/* X6: the session ended. The code stays in this browser (drafts); once back in, the page goes on. */}
      <MilestoneToast keys={toastKeys} onDone={(shown) => setToastKeys((keys) => keys.slice(shown))} />
      <SessionExpiredDialog
        open={sessionLost}
        onSignedIn={() => {
          setSessionLost(false);
          setSignedInAgain((n) => n + 1);
        }}
      />

      {finished && moduleDone ? (
        <ModuleDoneScreen done={moduleDone.done} milestones={moduleDone.milestones} lang={lang} />
      ) : finished && !view.project ? (
        // On its way to the end-of-lesson page (C5).
        <main aria-busy="true" className="flex flex-1 flex-col items-center gap-3 p-6">
          {/* If the page does not open (no network), the way on is here. */}
          <Link href={`/app/lesson/${view.id}/done`} className="text-sm text-(--link)">
            {t("finish")}
          </Link>
        </main>
      ) : finished ? (
        <LessonDone view={view} lang={lang} onBack={() => void goTo(0)} />
      ) : python.state === "failed" && !serverMode && !pageOnServer && page?.kind !== "item" ? (
        <PythonFailed onServer={() => setServerMode(true)} onRetry={python.retry} />
      ) : python.state === "failed" &&
        !serverMode &&
        !pageOnServer &&
        page?.kind === "item" &&
        page.item.kind !== "multiple_choice" &&
        page.item.kind !== "predict_output" ? (
        <PythonFailed onServer={() => setServerMode(true)} onRetry={python.retry} />
      ) : (
        <div className="grid flex-1 gap-6 p-6 max-md:gap-5 max-md:p-4 lg:grid-cols-[260px_400px_minmax(0,1fr)] md:max-lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <aside className="flex flex-col gap-4 max-lg:hidden">
            <Card size="sm" className="gap-1 p-3">
              <ol className="m-0 flex list-none flex-col gap-1 p-0" aria-label={t("outline")}>
                {pages.map((entry, index) => {
                  const done = isDone(index);
                  const open = index <= reached || completed;
                  return (
                    <li key={entry.kind === "concept" ? "concept" : entry.item.id}>
                      <Button
                        variant="row"
                        disabled={!open}
                        aria-current={index === current ? "step" : undefined}
                        onClick={() => void goTo(index)}
                        className="w-full gap-3 rounded-(--radius-sm) px-2.5 py-2 text-sm aria-[current=step]:bg-selected aria-[current=step]:font-label"
                      >
                        {done ? (
                          <span className="grid size-5 place-items-center rounded-full bg-success text-success-foreground [--icon-size:12px]">
                            <Icon name="check" />
                          </span>
                        ) : (
                          <span
                            className={cn(
                              "size-5 rounded-full border",
                              index === current ? "border-2 border-brand" : "border-halo",
                            )}
                          />
                        )}
                        {stepLabel(index)}
                        <span className="sr-only">{done ? ` · ${t("done")}` : ""}</span>
                      </Button>
                    </li>
                  );
                })}
              </ol>
            </Card>
            {view.concept.example ? (
              <div className="flex flex-col gap-2 rounded-(--radius-surface) bg-page p-4">
                <p className="m-0 font-mono text-caption uppercase tracking-[0.18em] text-muted-foreground">
                  {t("conceptEyebrow")}
                </p>
                <CodeBlock variant="muted" className="text-[13px]">
                  <CodeBlockContent>{view.concept.example.code}</CodeBlockContent>
                </CodeBlock>
                <p className="m-0 text-caption text-muted-foreground">{view.remember[lang]}</p>
              </div>
            ) : null}
          </aside>

          <nav aria-label={t("outline")} className="-mx-1 flex gap-2 overflow-x-auto px-1 lg:hidden">
            {pages.map((entry, index) => (
              <Button
                variant="ghost"
                size="xs"
                key={entry.kind === "concept" ? "concept" : entry.item.id}
                disabled={!(index <= reached || completed)}
                aria-current={index === current ? "step" : undefined}
                onClick={() => void goTo(index)}
                className={cn(
                  "shrink-0 rounded-(--radius-sm) px-2.5 py-1 text-caption",
                  isDone(index) ? "bg-success text-success-foreground" : "bg-page text-muted-foreground",
                  index === current && !isDone(index) && "bg-selected text-foreground font-label",
                )}
              >
                {chipLabel(pages[index], t)}
              </Button>
            ))}
          </nav>

          {page?.kind === "concept" ? (
            <ConceptPage
              key="concept"
              view={view}
              context={pageContext}
              onNext={next}
              nextLabel={view.project ? t("toProject") : t("understood")}
              moving={moving}
            />
          ) : page?.kind === "item" ? (
            page.item.kind === "multiple_choice" || page.item.kind === "predict_output" ? (
              <ClosedItem
                key={page.item.id}
                item={page.item}
                eyebrow={eyebrowOf(page, itemPages.length, t)}
                context={pageContext}
                answered={resolved.has(page.item.id)}
                onNext={next}
                nextLabel={nextLabel}
                moving={moving}
              />
            ) : (
              <CodeItem
                key={page.item.id}
                item={page.item}
                eyebrow={eyebrowOf(page, itemPages.length, t)}
                context={pageContext}
                solved={resolved.has(page.item.id)}
                solutionShown={solutionShown.has(page.item.id)}
                onNext={next}
                nextLabel={nextLabel}
                moving={moving}
              />
            )
          ) : null}
          <DocLinks refs={view.docRefs} lang={lang} />
        </div>
      )}

      <TutorDrawer
        open={tutorOpen}
        onOpenChange={setTutorOpen}
        lessonId={view.id}
        lang={lang}
        item={page?.kind === "item" ? page.item : null}
        docRefs={view.docRefs}
        hints={page?.kind === "item" ? (view.progress.hints[page.item.id] ?? 0) : 0}
        request={tutor}
        onRequestHandled={() => setTutor(null)}
        onSolutionShown={(itemId) => context.onSolutionShown(itemId)}
        onSessionLost={() => setSessionLost(true)}
      />
    </div>
  );
}

type T = ReturnType<typeof useTranslations<"Lesson">>;

function pageLabel(page: LessonView["pages"][number] | undefined, t: T): string {
  if (!page || page.kind === "concept") return t("concept");
  if (page.phase === "check") return t("check");
  if (page.phase === "project") return t("project");
  return t("exercise", { number: page.number });
}

function chipLabel(page: LessonView["pages"][number] | undefined, t: T): string {
  if (!page || page.kind === "concept") return t("conceptChip");
  if (page.phase === "check") return t("check");
  if (page.phase === "project") return t("project");
  return t("exerciseChip", { number: page.number });
}

function eyebrowOf(page: Extract<LessonView["pages"][number], { kind: "item" }>, total: number, t: T): string {
  if (page.phase === "check") return t("checkEyebrow");
  if (page.phase === "project") return t("projectEyebrow");
  return t("exerciseEyebrow", { number: page.number, total: Math.min(3, total) });
}

/** X7: Python cannot start in this browser. The lesson goes on, run on the server. */
function PythonFailed({ onServer, onRetry }: { onServer: () => void; onRetry: () => void }) {
  const t = useTranslations("Lesson");
  return (
    <div className="mx-auto w-full max-w-3xl p-6">
      <Alert variant="destructive" appearance="soft" live>
        <AlertTitle>{t("pythonFailedTitle")}</AlertTitle>
        <AlertDescription className="flex flex-col gap-4">
          <span>{t("pythonFailedText")}</span>
          <span className="flex flex-wrap gap-3">
            <Button variant="brand" onClick={onServer} data-testid="continue-on-server">
              {t("continueOnServer")}
            </Button>
            <Button variant="secondary" onClick={onRetry}>
              {t("retryBrowser")}
            </Button>
          </span>
          <span className="text-caption">{t("supportedBrowsers")}</span>
        </AlertDescription>
      </Alert>
    </div>
  );
}

/** The end of the lesson: the one thing to remember, then back to Today (the full summary screen is #27). */
function LessonDone({ view, lang, onBack }: { view: LessonView; lang: Lang; onBack: () => void }) {
  const t = useTranslations("Lesson");
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 p-6 py-12">
      <Alert variant="success" appearance="soft" live>
        <AlertTitle>{t("doneTitle")}</AlertTitle>
        <AlertDescription>{t("doneText", { title: view.title[lang] })}</AlertDescription>
      </Alert>
      <Card className="gap-2">
        <p className="m-0 font-mono text-caption uppercase tracking-[0.18em] text-muted-foreground">{t("remember")}</p>
        <p className="m-0 text-lg">{view.remember[lang]}</p>
      </Card>
      <div className="flex flex-wrap gap-3">
        <Link href="/app" className={cn(buttonClass({ variant: "brand" }), "no-underline")} data-testid="back-to-today">
          {t("backToToday")}
        </Link>
        <Button variant="secondary" onClick={onBack}>
          {t("reviewLesson")}
        </Button>
      </div>
    </main>
  );
}
