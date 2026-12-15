"use client";

import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { LinkButton } from "@/components/pylab/link-button";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { MILESTONE_ICON } from "./milestone-icon";
import { milestoneParts } from "./milestone-text";

const SHOW_AFTER_MS = 600;
const STAY_MS = 6000;

/**
 * The quiet toast of a new milestone (board G5): it slides up 12px and fades in 240ms after the green bar has landed,
 * stays six seconds (longer while the pointer or the focus is on it, Escape closes it), and never takes focus. Several at once become one line.
 * `role="status"` announces it politely; the mark is still. No sound, no confetti.
 */
/** `onDone` gets how many keys the toast showed, so those that arrived while it left are not lost. */
export function MilestoneToast({ keys, onDone }: { keys: readonly string[]; onDone: (shown: number) => void }) {
  const t = useTranslations("Milestones");
  const [visible, setVisible] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const done = useRef(onDone);
  done.current = onDone;
  const box = useRef<HTMLDivElement>(null);
  /** Where the focus was before it moved into the toast (the close button or the link): it goes back there. */
  const before = useRef<Element | null>(null);
  const count = keys.length;
  const has = count > 0;
  const shown = useRef(count);
  shown.current = count;

  const close = useCallback(() => {
    setVisible(false);
    setLeaving(true);
    const back = before.current;
    before.current = null;
    if (box.current?.contains(document.activeElement) && back instanceof HTMLElement && back.isConnected) back.focus();
    const shownNow = shown.current;
    window.setTimeout(() => {
      done.current(shownNow);
      setLeaving(false);
    }, 240);
  }, []);

  // The toast comes in once, after the bar; milestones that arrive meanwhile join it without it leaving and returning.
  useEffect(() => {
    if (!has || leaving) return;
    const id = window.setTimeout(() => setVisible(true), SHOW_AFTER_MS);
    return () => window.clearTimeout(id);
  }, [has, leaving]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `count` restarts the six seconds when more milestones join.
  useEffect(() => {
    if (!visible || hovered || focused) return;
    const id = window.setTimeout(close, STAY_MS);
    return () => window.clearTimeout(id);
  }, [visible, hovered, focused, close, count]);

  const first = milestoneParts(keys[0] ?? "");
  const title =
    count === 0
      ? ""
      : count > 1
        ? t("toast.many", { count })
        : t(`names.${first.id}` as "names.first-run", { band: first.band ?? "" });
  const nameOf = (key: string) => {
    const parts = milestoneParts(key);
    return t(`names.${parts.id}` as "names.first-run", { band: parts.band ?? "" });
  };
  // One toast for several: the count, then every name (board G5).
  const names = keys.map(nameOf).join(" · ");
  return (
    // The live region is always there, empty: a region added together with its text is not reliably announced.
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4 max-md:bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:justify-end md:px-6"
    >
      {count > 0 ? (
        <Alert
          ref={box}
          data-testid="milestone-toast"
          data-visible={visible || undefined}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          inert={!visible}
          onFocus={(event) => {
            setFocused(true);
            if (!box.current?.contains(event.relatedTarget as Node | null))
              before.current = event.relatedTarget as Element | null;
          }}
          onBlur={(event) => {
            if (!box.current?.contains(event.relatedTarget as Node | null)) setFocused(false);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") close();
          }}
          // The kit's card with the one popup shadow; the toast's own slide (globals.css) replaces the alert's drop-in.
          className="milestone-toast pointer-events-auto flex w-[min(400px,calc(100vw-2rem))] animate-none items-start gap-3 p-4 text-sm shadow-popup [--alert-icon:var(--success)] [&>svg]:mt-0.5 [&>svg]:shrink-0 [&>svg]:animate-none"
        >
          <Icon name={MILESTONE_ICON[first.id] ?? "check"} />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <AlertTitle>{title}</AlertTitle>
            <AlertDescription className="text-caption">{count === 1 ? t("toast.one") : names}</AlertDescription>
            <LinkButton href="/app/milestones" variant="link" size="inline" className="mt-1 w-fit">
              {t("toast.see")}
            </LinkButton>
          </div>
          <AlertAction className="shrink-0">
            <Button variant="ghost" size="icon-xs" onClick={close} aria-label={t("toast.close")}>
              <Icon name="x" />
            </Button>
          </AlertAction>
        </Alert>
      ) : null}
    </div>
  );
}
