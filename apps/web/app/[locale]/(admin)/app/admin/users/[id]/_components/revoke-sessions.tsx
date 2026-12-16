"use client";

import { useTranslations } from "next-intl";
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
import { useRouter } from "@/i18n/navigation";
import { authClient } from "@/lib/auth-client";

/**
 * J5, "End all": closes every session of the person, after asking. Through Better Auth's admin plugin (permission
 * session:revoke); packages/auth records it with the number of sessions before.
 */
export function RevokeSessions({ userId, email }: { userId: string; email: string }) {
  const t = useTranslations("AdminUsers");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function confirm() {
    setPending(true);
    setFailed(false);
    const { error } = await authClient.admin.revokeUserSessions({ userId });
    setPending(false);
    if (error) return setFailed(true);
    setOpen(false);
    router.refresh();
  }

  return (
    <>
      <Button
        variant="link"
        className="font-medium no-underline"
        onClick={() => {
          setFailed(false);
          setOpen(true);
        }}
        data-testid="admin-user-end-sessions"
      >
        {t("detail.endAll")}
      </Button>
      <Dialog open={open} onOpenChange={(next: boolean) => !next && setOpen(false)}>
        {open && (
          <DialogContent closeLabel={t("cancel")}>
            <DialogHeader>
              <DialogTitle>{t("dialogs.revoke.title", { email })}</DialogTitle>
              <DialogDescription>{t("dialogs.revoke.body")}</DialogDescription>
            </DialogHeader>
            {failed && <AuthNotice tone="error">{t("errors.generic")}</AuthNotice>}
            <DialogFooter>
              <Button variant="cancel" onClick={() => setOpen(false)}>
                {t("cancel")}
              </Button>
              <Button variant="destructive" pending={pending} onClick={confirm}>
                {t("dialogs.revoke.confirm")}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
