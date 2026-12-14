"use client";

import { useTranslations } from "next-intl";
import { Progress } from "@/components/ui/progress";

/** "Getting Python ready in the browser…" with a running bar, in the run bar while Pyodide boots (C2-loading). */
export function PythonWarmup() {
  const t = useTranslations("Lesson");
  return (
    <div role="status" className="flex min-w-0 flex-1 flex-col gap-1.5">
      <span className="text-sm text-muted-foreground">{t("warmup")}</span>
      <Progress aria-label={t("warmup")} className="w-36 [--progress-thickness:4px]" value={null} />
    </div>
  );
}
