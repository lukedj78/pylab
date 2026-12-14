"use client";

import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { startPlacementPathAction } from "@/app/[locale]/app/placement/actions";
import { Button, buttonClass } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

/** B4's actions: start the path, the one primary; retaking the test is the quiet way out. */
export function PlacementResultActions({
  attemptId,
  label,
  onPath,
}: {
  attemptId: string;
  label: string;
  /** Already on the path this result gives: Today, not a new start. */
  onPath: boolean;
}) {
  const t = useTranslations("PlacementResult");
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap gap-3">
      {onPath ? (
        <Link href="/app" className={buttonClass({ variant: "brand" })} data-testid="placement-start-path">
          {label}
        </Link>
      ) : (
        <Button
          variant="brand"
          pending={pending}
          onClick={() => start(() => startPlacementPathAction(attemptId))}
          data-testid="placement-start-path"
        >
          {label}
        </Button>
      )}
      <Link href="/app/placement" className={buttonClass({ variant: "secondary" })}>
        {t("retake")}
      </Link>
    </div>
  );
}
