"use client";

import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { startFromP1Action } from "@/app/[locale]/app/(shell)/actions";
import { startPlacementAction } from "@/app/[locale]/app/placement/actions";
import { Button } from "@/components/ui/button";

/** B1's actions: Start (or Resume) the test, the primary one; "I have never programmed: start from P1" beside it. */
export function PlacementStartActions({
  resume,
  offerP1 = true,
}: {
  resume: boolean;
  /** "Start from P1": offered before any path, not on a retake. */
  offerP1?: boolean;
}) {
  const t = useTranslations("Placement");
  const [starting, start] = useTransition();
  const [skipping, skip] = useTransition();
  return (
    <div className="flex flex-wrap gap-3">
      <Button
        variant="brand"
        pending={starting}
        disabled={skipping}
        onClick={() => start(() => startPlacementAction())}
        data-testid="placement-start"
      >
        {resume ? t("resume") : t("start")}
      </Button>
      {resume || !offerP1 ? null : (
        <Button
          variant="secondary"
          pending={skipping}
          disabled={starting}
          onClick={() => skip(() => startFromP1Action())}
        >
          {t("fromP1")}
        </Button>
      )}
    </div>
  );
}
