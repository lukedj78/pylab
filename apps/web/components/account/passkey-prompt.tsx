"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { AuthNotice } from "@/components/pylab/auth/auth-parts";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { usePathname, useRouter } from "@/i18n/navigation";
import { authClient, passkeysSupported } from "@/lib/auth-client";
import { deviceName, PASSKEY_LATER_COOKIE, PASSKEY_LATER_SECONDS } from "@/lib/passkey-device";

/** "Later": no offer on this device for a week (issue #13). */
function remindLater() {
  const secure = window.location.protocol === "https:" ? "; secure" : "";
  // biome-ignore lint/suspicious/noDocumentCookie: one fixed cookie; the Cookie Store API is missing in some browsers.
  document.cookie = `${PASSKEY_LATER_COOKIE}=1; path=/; max-age=${PASSKEY_LATER_SECONDS}; samesite=lax${secure}`;
}

/**
 * Board A5: after signing in, to someone with no passkey yet, the offer to make one on this device, so the next sign-in
 * needs no code. The shell layout renders it only then (no passkey, no "Later" this week, not while an admin sees the
 * app as the person); it opens on Today only (never over an exam, a placement test or the account page, where the
 * last passkey may just have been removed), and only where the browser can make a passkey. "Later", or closing it,
 * waits a week.
 */
export function PasskeyPrompt() {
  const t = useTranslations("Account.prompt");
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  // Once per visit to Today: leaving Today without answering keeps the offer for the next visit.
  const onToday = pathname === "/app";
  useEffect(() => {
    if (onToday && passkeysSupported()) setOpen(true);
  }, [onToday]);

  function later() {
    remindLater();
    setOpen(false);
  }

  async function create() {
    setPending(true);
    setFailed(false);
    const name = deviceName(navigator.userAgent) ?? undefined;
    const result = await authClient.passkey.addPasskey(name ? { name } : {}).catch(() => ({ error: true }));
    setPending(false);
    if (result?.error) {
      setFailed(true);
      return;
    }
    setOpen(false);
    router.refresh();
  }

  return (
    <AlertDialog
      open={open && onToday}
      onOpenChange={(next) => {
        if (!next && !pending) later();
      }}
    >
      <AlertDialogContent data-testid="passkey-prompt">
        <AlertDialogMedia>
          <Icon name="key" />
        </AlertDialogMedia>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("title")}</AlertDialogTitle>
          <AlertDialogDescription>{t("body")}</AlertDialogDescription>
        </AlertDialogHeader>
        {failed && <AuthNotice tone="error">{t("failed")}</AuthNotice>}
        <AlertDialogFooter>
          <Button variant="outline" disabled={pending} onClick={later}>
            {t("later")}
          </Button>
          <Button variant="brand" pending={pending} onClick={create}>
            {t("create")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
