"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { deleteAccountAction } from "@/app/[locale]/app/(shell)/account/actions";
import { AuthNotice } from "@/components/pylab/auth/auth-parts";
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
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

type DeleteError = "session" | "mismatch" | "forbidden" | "failed";

/**
 * "Your data" on board F1 and the dialog F2: the export (a JSON file of everything stored, from /api/account/export)
 * and the deletion, which starts only once the confirmation word is typed (ELIMINA, DELETE in English). Each shows its
 * loading; the deletion ends on its success state, then the home page, signed out.
 */
export function DataActions() {
  const t = useTranslations("Account.data");
  const locale = useLocale();
  const word = t("deleteWord");

  const [exporting, setExporting] = useState(false);
  const [exported, setExported] = useState<"ok" | "failed" | null>(null);

  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [error, setError] = useState<DeleteError | null>(null);

  async function exportData() {
    setExporting(true);
    setExported(null);
    try {
      const response = await fetch("/api/account/export", { cache: "no-store" });
      if (!response.ok) throw new Error(String(response.status));
      const url = URL.createObjectURL(await response.blob());
      const name = /filename="([^"]+)"/.exec(response.headers.get("content-disposition") ?? "")?.[1];
      const link = document.createElement("a");
      link.href = url;
      link.download = name ?? "pylab-data.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setExported("ok");
    } catch {
      setExported("failed");
    } finally {
      setExporting(false);
    }
  }

  const matches = typed.trim().toUpperCase() === word;

  async function deleteAccount() {
    if (!matches || deleting) return;
    setDeleting(true);
    setError(null);
    const result = await deleteAccountAction(typed).catch(() => ({ ok: false as const, error: "failed" as const }));
    setDeleting(false);
    if (result.ok) setDeleted(true);
    else setError(result.error);
  }

  /** Clears the cookies of the session that went with the account, then the home page. */
  const goHome = async () => {
    await fetch("/api/auth/sign-out", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    }).catch(() => null);
    window.location.assign(`/${locale}`);
  };

  return (
    <>
      <div className="flex flex-wrap gap-3 max-sm:flex-col max-sm:[&>*]:w-full">
        <Button variant="outline" pending={exporting} onClick={exportData}>
          {t("export")}
        </Button>
        <AlertDialog
          open={open}
          onOpenChange={(next) => {
            if (deleted) return void goHome();
            if (deleting) return;
            setOpen(next);
            if (!next) {
              setTyped("");
              setError(null);
            }
          }}
        >
          <AlertDialogTrigger variant="destructive-outline">{t("delete")}</AlertDialogTrigger>
          <AlertDialogContent variant="destructive" data-testid="delete-dialog">
            {deleted ? (
              <>
                <AlertDialogHeader>
                  <AlertDialogTitle>{t("deletedTitle")}</AlertDialogTitle>
                  <AlertDialogDescription>{t("deletedBody")}</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <Button onClick={goHome}>{t("deletedHome")}</Button>
                </AlertDialogFooter>
              </>
            ) : (
              <>
                <AlertDialogHeader>
                  <AlertDialogTitle>{t("deleteTitle")}</AlertDialogTitle>
                  <AlertDialogDescription>{t("deleteBody")}</AlertDialogDescription>
                </AlertDialogHeader>
                <form
                  id="delete-account"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void deleteAccount();
                  }}
                >
                  <Field name="confirmation">
                    <FieldLabel>{t("deleteLabel", { word })}</FieldLabel>
                    <Input
                      name="confirmation"
                      autoComplete="off"
                      autoCapitalize="characters"
                      spellCheck={false}
                      placeholder={word}
                      value={typed}
                      disabled={deleting}
                      onChange={(event) => setTyped(event.target.value)}
                    />
                  </Field>
                </form>
                {error && <AuthNotice tone="error">{t(`errors.${error}`)}</AuthNotice>}
                <AlertDialogFooter>
                  <AlertDialogCancel disabled={deleting}>{t("cancel")}</AlertDialogCancel>
                  <Button
                    type="submit"
                    form="delete-account"
                    variant="destructive"
                    disabled={!matches}
                    pending={deleting}
                  >
                    {t("deleteConfirm")}
                  </Button>
                </AlertDialogFooter>
              </>
            )}
          </AlertDialogContent>
        </AlertDialog>
      </div>
      {exported && (
        <AuthNotice tone={exported === "ok" ? "success" : "error"}>
          {exported === "ok" ? t("exported") : t("exportFailed")}
        </AuthNotice>
      )}
    </>
  );
}
