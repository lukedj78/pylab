"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { AuthNotice } from "@/components/pylab/auth/auth-parts";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { reassessExamAction } from "../../actions";

/**
 * "Resume the exam's assessment" (#166, permission exam:reassess): for a learner whose final project's review is stuck,
 * the run that failed is asked again. It says what it found; the services record the action.
 */
export function ReassessExam({ userId, email }: { userId: string; email: string }) {
  const t = useTranslations("AdminUsers");
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState<"resumed" | "none" | "running" | null>(null);

  async function confirm() {
    setPending(true);
    setFailed(false);
    const result = await reassessExamAction({ userId, locale }).catch(() => ({ ok: false as const }));
    setPending(false);
    if (!result.ok) return setFailed(true);
    setNotice(result.outcome);
  }

  return (
    <>
      <Button
        variant="secondary"
        className="self-start"
        onClick={() => {
          setFailed(false);
          setNotice(null);
          setOpen(true);
        }}
        data-testid="admin-reassess-exam"
      >
        {t("actions.reassess")}
      </Button>
      <Dialog open={open} onOpenChange={(next: boolean) => !next && setOpen(false)}>
        {open && (
          <DialogContent closeLabel={t("cancel")}>
            <DialogHeader>
              <DialogTitle>{t("dialogs.reassess.title", { email })}</DialogTitle>
              <DialogDescription>{t("dialogs.reassess.body")}</DialogDescription>
            </DialogHeader>
            {failed && <AuthNotice tone="error">{t("errors.generic")}</AuthNotice>}
            {notice === "resumed" && <AuthNotice tone="success">{t("reassess.resumed")}</AuthNotice>}
            {notice && notice !== "resumed" ? (
              <p className="m-0 text-sm text-muted-foreground" role="status">
                {t(`reassess.${notice}`)}
              </p>
            ) : null}
            <DialogFooter>
              <Button variant="cancel" onClick={() => setOpen(false)}>
                {t("cancel")}
              </Button>
              <Button variant="brand" pending={pending} disabled={notice !== null} onClick={confirm}>
                {t("dialogs.reassess.confirm")}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
