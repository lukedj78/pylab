"use client";

import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { startExamAction } from "@/app/[locale]/app/exam/actions";
import { Button, buttonClass } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

/** E1's actions: Start (or Resume) the exam, the primary one, when it is open; "Later" back to Today. */
export function ExamStartActions({ open, resume }: { open: boolean; resume: boolean }) {
  const t = useTranslations("Exam");
  const [starting, start] = useTransition();
  return (
    <div className="flex flex-wrap gap-3">
      {open ? (
        <Button
          variant="brand"
          pending={starting}
          onClick={() => start(() => startExamAction())}
          data-testid="exam-start"
        >
          {resume ? t("resume") : t("start")}
        </Button>
      ) : null}
      <Link href="/app" className={buttonClass({ variant: "secondary" })} data-testid="exam-later">
        {t("later")}
      </Link>
    </div>
  );
}
