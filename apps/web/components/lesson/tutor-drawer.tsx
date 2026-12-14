"use client";

import type { ClientItem } from "@pylab/services";
import { useEveAgent } from "eve/react";
import { useTranslations } from "next-intl";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { explainAction, hintAction, revealSolutionAction } from "@/app/[locale]/app/lesson/[id]/actions";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { CodeDiff } from "@/components/ui/code-diff";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { draftKey } from "./code-item";
import type { Lang, TutorRequest } from "./types";

const MAX_HINTS = 3;
const eyebrowClass = "m-0 font-mono text-caption uppercase tracking-[0.18em]";

type Entry =
  | { id: string; kind: "hint"; level: number; text: string }
  | { id: string; kind: "explain"; text: string }
  | { id: string; kind: "note"; text: string };

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lessonId: string;
  lang: Lang;
  item: ClientItem | null;
  /** Hints the learner already used on this item (from the saved progress). */
  hints: number;
  request: TutorRequest | null;
  onRequestHandled: () => void;
  onSolutionShown: (itemId: string) => void;
  onSessionLost: () => void;
};

/**
 * The tutor (C4): a 380px panel beside the lesson, a sheet from the bottom on a phone, closed until the learner opens
 * it. Graded hints (three, one at a time), the explanation of an error, free questions to the agent, and, after the
 * third hint and a yes to the warning, the solution beside the learner's code. It never sees the solution before then.
 */
export function TutorDrawer(props: Props) {
  // A new item starts a new set of hints.
  return <TutorPanel key={props.item?.id ?? "none"} {...props} />;
}

function TutorPanel({
  open,
  onOpenChange,
  lessonId,
  lang,
  item,
  hints,
  request,
  onRequestHandled,
  onSolutionShown,
  onSessionLost,
}: Props) {
  const t = useTranslations("Tutor");
  const codeItem = item && item.kind !== "multiple_choice" && item.kind !== "predict_output" ? item : null;
  const [used, setUsed] = useState(hints);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [solution, setSolution] = useState<{ before: string; after: string } | null>(null);
  const [question, setQuestion] = useState("");
  const counter = useRef(0);
  const solutionRef = useRef<HTMLDivElement>(null);
  // The solution opens under the hints: bring it into view.
  useEffect(() => {
    if (solution) solutionRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [solution]);
  const nextId = () => `entry-${++counter.current}`;

  const currentCode = () => {
    if (!codeItem) return "";
    return window.localStorage.getItem(draftKey(codeItem.id)) ?? codeItem.starter;
  };

  const failed = (error: "session" | "limit" | "refused" | "failed") => {
    if (error === "session") return onSessionLost();
    setEntries((list) => [...list, { id: nextId(), kind: "note", text: error === "limit" ? t("limit") : t("failed") }]);
  };

  const askHint = async (code: string) => {
    if (!codeItem || busy || used >= MAX_HINTS) return;
    setBusy(true);
    const result = await hintAction(lessonId, codeItem.id, code, lang);
    setBusy(false);
    if (!result.ok) return failed(result.error);
    setUsed(result.value.level);
    setEntries((list) => [...list, { id: nextId(), kind: "hint", level: result.value.level, text: result.value.text }]);
  };

  const explain = async (code: string, error: Extract<TutorRequest, { kind: "explain" }>["error"]) => {
    setBusy(true);
    const result = await explainAction(code, error, lang);
    setBusy(false);
    if (!result.ok) return failed(result.error);
    setEntries((list) => [...list, { id: nextId(), kind: "explain", text: result.value.text }]);
  };

  const reveal = async () => {
    if (!codeItem) return;
    const before = currentCode();
    const result = await revealSolutionAction(lessonId, codeItem.id);
    if (!result.ok) return failed(result.error);
    setSolution({ before, after: result.value.solution });
    onSolutionShown(codeItem.id);
  };

  // What the page asked for when it opened the tutor: the next hint, or an error to explain.
  const handled = useRef<TutorRequest | null>(null);
  useEffect(() => {
    if (!open || !request || handled.current === request) return;
    handled.current = request;
    onRequestHandled();
    if (request.kind === "hint") void askHint(request.code);
    else void explain(request.code, request.error);
  });

  // Free questions go to the agent, with the lesson and the item as context (never the solution).
  const agent = useEveAgent({
    prepareSend: (input) => ({ ...input, clientContext: contextFor(lessonId, lang, item, currentCode()) }),
  });
  const chat = agent.messages.flatMap((message) => {
    const text = message.parts
      .flatMap((part) => (part.type === "text" ? [part.text] : []))
      .join("")
      .trim();
    return text ? [{ id: message.id, role: message.role, text }] : [];
  });
  const thinking = agent.status !== "idle";
  const send = (event: FormEvent) => {
    event.preventDefault();
    const text = question.trim();
    if (!text || thinking) return;
    setQuestion("");
    void agent.send(text).catch(() => failed("failed"));
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange} side="right" phoneSide="bottom">
      <SheetContent
        id="tutor-drawer"
        data-testid="tutor-drawer"
        showOverlay={false}
        closeLabel={t("close")}
        className="gap-5 p-6 data-[side=right]:w-[min(380px,100vw)]"
      >
        <SheetHeader>
          <SheetTitle>{t("title")}</SheetTitle>
          <SheetDescription>{codeItem ? t("aboutItem") : t("aboutLesson")}</SheetDescription>
        </SheetHeader>

        <SheetBody className="gap-4" aria-live="polite">
          {entries.length === 0 && chat.length === 0 && !solution && (
            <p className="m-0 text-sm text-muted-foreground">{t("empty")}</p>
          )}

          {entries.map((entry) =>
            entry.kind === "hint" ? (
              <div key={entry.id} className="grid gap-1.5 rounded-surface bg-violet-soft p-4" data-testid="tutor-hint">
                <p className={`${eyebrowClass} text-violet`}>{t("hintOf", { level: entry.level, of: MAX_HINTS })}</p>
                <p className="m-0 text-sm leading-body">{entry.text}</p>
              </div>
            ) : entry.kind === "explain" ? (
              <div
                key={entry.id}
                className="grid gap-1.5 rounded-surface border border-halo p-4"
                data-testid="tutor-explain"
              >
                <p className={`${eyebrowClass} text-muted-foreground`}>{t("explainEyebrow")}</p>
                <p className="m-0 text-sm leading-body">{entry.text}</p>
              </div>
            ) : (
              <p key={entry.id} className="m-0 rounded-surface bg-warning-soft p-3 text-sm">
                {entry.text}
              </p>
            ),
          )}

          {chat.map((message) => (
            <div
              key={message.id}
              className={
                message.role === "user"
                  ? "ms-8 rounded-surface bg-selected p-3 text-sm"
                  : "me-8 whitespace-pre-wrap rounded-surface border border-halo p-3 text-sm leading-body"
              }
            >
              {message.text}
            </div>
          ))}
          {thinking && <p className="m-0 text-sm text-muted-foreground">{t("thinking")}</p>}

          {solution && (
            <div ref={solutionRef} className="grid gap-2" data-testid="tutor-solution">
              <p className={`${eyebrowClass} text-muted-foreground`}>{t("solutionEyebrow")}</p>
              <CodeDiff
                before={solution.before}
                after={solution.after}
                beforeTitle={t("yourCode")}
                afterTitle={t("solution")}
                layout="unified"
              />
              <p className="m-0 text-sm text-muted-foreground">{t("solutionNote")}</p>
            </div>
          )}
        </SheetBody>

        <SheetFooter className="gap-3 pt-0">
          {codeItem && !solution && (
            <div className="flex flex-wrap gap-2">
              {used < MAX_HINTS ? (
                <Button
                  variant="secondary"
                  onClick={() => void askHint(currentCode())}
                  pending={busy}
                  data-testid="tutor-next-hint"
                >
                  {used === 0 ? t("firstHint") : t("nextHint", { level: used + 1, of: MAX_HINTS })}
                </Button>
              ) : (
                <Button variant="secondary" onClick={() => setConfirming(true)} data-testid="tutor-show-solution">
                  {t("showSolution")}
                </Button>
              )}
            </div>
          )}
          <form onSubmit={send} className="grid gap-2">
            <Textarea
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              placeholder={t("askPlaceholder")}
              aria-label={t("ask")}
              rows={2}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) send(event);
              }}
            />
            <Button type="submit" variant="ghost" className="justify-self-end" disabled={!question.trim() || thinking}>
              {t("send")}
            </Button>
          </form>
        </SheetFooter>
      </SheetContent>

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("confirmTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("confirmText")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => reveal()} data-testid="tutor-confirm-solution">
              {t("confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Sheet>
  );
}

/** What the agent is told with each question: the lesson, the item and the learner's code. Never the solution. */
function contextFor(lessonId: string, lang: Lang, item: ClientItem | null, code: string): string {
  const language = lang === "it" ? "Italian" : "English";
  return [
    `The learner is in lesson ${lessonId} of PyLab, with the tutor panel open. Answer in ${language}.`,
    item
      ? `They are on item ${item.id} (${item.kind}): "${item.prompt[lang]}".`
      : "They are reading the lesson's concept.",
    code ? `Their code so far:\n${code}` : "",
    "Do not give the solution or write the line they need: point the way.",
  ]
    .filter(Boolean)
    .join("\n");
}
