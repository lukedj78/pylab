"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { AccountRow, AccountRows } from "@/components/account/account-section";
import { AuthNotice } from "@/components/pylab/auth/auth-parts";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useRouter } from "@/i18n/navigation";
import { authClient, passkeysSupported } from "@/lib/auth-client";
import { deviceName } from "@/lib/passkey-device";

export type PasskeyRow = { id: string; label: string; added: string | null };

/**
 * The passkeys of board F1: each with Remove (after a confirmation: the code by email still works without one), and
 * "Add a passkey" on this device. Better Auth checks on the server that the passkey is the caller's own, and refuses
 * both while an admin sees the app as the person (packages/auth, NOT_WHILE_IMPERSONATING).
 */
export function PasskeyList({ passkeys, readOnly = false }: { passkeys: PasskeyRow[]; readOnly?: boolean }) {
  const t = useTranslations("Account.passkeys");
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  async function add() {
    setNotice(null);
    if (!passkeysSupported()) {
      setNotice({ tone: "error", text: t("unsupported") });
      return;
    }
    setAdding(true);
    const name = deviceName(navigator.userAgent) ?? undefined;
    const result = await authClient.passkey
      .addPasskey(name ? { name } : {})
      .catch(() => ({ error: { code: "UNKNOWN_ERROR" } }));
    setAdding(false);
    if (result?.error) {
      // This device's authenticator already holds a passkey for PyLab (WebAuthn's excluded credentials).
      const already = "code" in result.error && result.error.code === "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED";
      setNotice({ tone: "error", text: t(already ? "alreadyHere" : "addFailed") });
      return;
    }
    setNotice({ tone: "success", text: t("added") });
    router.refresh();
  }

  async function remove(id: string) {
    setNotice(null);
    const result = await authClient.passkey.deletePasskey({ id }).catch(() => ({ error: true }));
    if (result?.error) {
      setNotice({ tone: "error", text: t("removeFailed") });
      return;
    }
    setNotice({ tone: "success", text: t("removed") });
    router.refresh();
  }

  return (
    <>
      {passkeys.length > 0 ? (
        <AccountRows>
          {passkeys.map((key) => (
            <AccountRow key={key.id} testId="passkey-row" label={key.label}>
              <span className="flex items-center gap-4">
                {key.added && <span className="max-sm:hidden">{key.added}</span>}
                {!readOnly && (
                  <AlertDialog>
                    <AlertDialogTrigger
                      variant="link"
                      className="min-h-11 text-(--destructive) decoration-(--destructive)"
                      aria-label={t("removeLabel", { name: key.label })}
                    >
                      {t("remove")}
                    </AlertDialogTrigger>
                    <AlertDialogContent variant="destructive" size="sm">
                      <AlertDialogHeader>
                        <AlertDialogTitle>{t("removeTitle")}</AlertDialogTitle>
                        <AlertDialogDescription>{t("removeBody", { name: key.label })}</AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
                        <AlertDialogAction variant="destructive" onClick={() => remove(key.id)}>
                          {t("remove")}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                )}
              </span>
            </AccountRow>
          ))}
        </AccountRows>
      ) : (
        <p className="m-0 text-sm text-muted-foreground">{t("none")}</p>
      )}
      {notice && <AuthNotice tone={notice.tone}>{notice.text}</AuthNotice>}
      {!readOnly && (
        <Button variant="outline" className="w-full" pending={adding} onClick={add}>
          {t("add")}
        </Button>
      )}
    </>
  );
}
