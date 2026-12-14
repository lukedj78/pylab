"use client";

import type { LearningPath } from "@pylab/contracts";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { changePathAction } from "@/app/[locale]/app/(shell)/path/actions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "@/lib/cn";

export type PathChoice = {
  readonly path: LearningPath;
  /** "P2 · Base" */
  readonly label: string;
  /** The path's topics, "Your current path", or that its lessons are being written. */
  readonly detail: string;
  readonly ready: boolean;
};

/**
 * "Change path" on D1 and its dialog D2. Changing path is an "ask first" action in the authority table: nothing moves
 * until Confirm. The progress stays (the dialog says so), and the current path is the one chosen when it opens.
 */
export function ChangePathDialog({ current, choices }: { current: LearningPath; choices: readonly PathChoice[] }) {
  const t = useTranslations("Path");
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<LearningPath>(current);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();

  const confirm = () =>
    start(async () => {
      setFailed(false);
      if (choice === current) return setOpen(false);
      const result = await changePathAction(choice).catch(() => ({ ok: false as const }));
      if (result.ok) setOpen(false);
      else setFailed(true);
    });

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (pending) return;
        setOpen(next);
        if (next) {
          setChoice(current);
          setFailed(false);
        }
      }}
    >
      <AlertDialogTrigger variant="link" className="shrink-0" data-testid="change-path">
        {t("change")}
      </AlertDialogTrigger>
      <AlertDialogContent data-testid="change-path-dialog">
        <AlertDialogHeader>
          <AlertDialogTitle>{t("changeTitle")}</AlertDialogTitle>
          <AlertDialogDescription>{t("changeText")}</AlertDialogDescription>
        </AlertDialogHeader>
        <RadioGroup
          value={choice}
          onValueChange={(value) => typeof value === "string" && setChoice(value as LearningPath)}
          aria-label={t("changeTitle")}
          className="gap-3"
        >
          {choices.map((entry) => (
            <Label
              key={entry.path}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-(--radius-surface) border border-halo bg-card px-4 py-3",
                choice === entry.path && "border-brand bg-selected",
                !entry.ready && "cursor-not-allowed opacity-60",
              )}
              data-testid={`path-choice-${entry.path}`}
            >
              <RadioGroupItem value={entry.path} disabled={!entry.ready || pending} className="mt-1" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-label">{entry.label}</span>
                <span className="text-sm text-muted-foreground">{entry.detail}</span>
              </span>
            </Label>
          ))}
        </RadioGroup>
        {failed ? (
          <Alert variant="destructive" appearance="soft-tone" size="sm" live>
            <AlertDescription>{t("changeFailed")}</AlertDescription>
          </Alert>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>{t("cancel")}</AlertDialogCancel>
          <Button variant="brand" pending={pending} onClick={confirm} data-testid="change-path-confirm">
            {t("confirm")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
