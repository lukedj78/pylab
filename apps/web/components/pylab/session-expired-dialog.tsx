"use client";
// X6 of the boards: the session ended while the person was working. The dialog lets them back in where they are, with
// a passkey or a code by email, so the code they were writing stays on the page; the caller saves it once they are in.
// It cannot be dismissed: there is nothing to do on the page without a session.
import { useLocale, useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { authClient, sendCode } from "@/lib/auth-client";
import { type AuthErrorKey, authErrorKey, isEmail } from "./auth/auth-error";
import { AuthNotice } from "./auth/auth-parts";
import { CodeForm } from "./auth/code-form";

type Props = {
  open: boolean;
  /** The address of the account that was signed in, when the page knows it: the code goes there at once. */
  email?: string | undefined;
  /** Called once the person is signed in again: save what was kept, then go on. */
  onSignedIn: () => void;
};

type Step = "choose" | "email" | "code";

export function SessionExpiredDialog({ open, email: known, onSignedIn }: Props) {
  const t = useTranslations("SessionExpired");
  const tAuth = useTranslations("Auth");
  const locale = useLocale();
  const [step, setStep] = useState<Step>("choose");
  const [email, setEmail] = useState(known ?? "");
  const [invalid, setInvalid] = useState(false);
  const [error, setError] = useState<AuthErrorKey | null>(null);
  const [pending, setPending] = useState<"passkey" | "code" | null>(null);

  function done() {
    setStep("choose");
    setPending(null);
    setError(null);
    onSignedIn();
  }

  async function withPasskey() {
    if (pending) return;
    setPending("passkey");
    setError(null);
    const result = await authClient.signIn.passkey().catch(() => ({ error: { status: 0 } }));
    if (result?.error) {
      setPending(null);
      setError(result.error.status === 429 ? "TOO_MANY_REQUESTS" : "PASSKEY_FAILED");
      return;
    }
    done();
  }

  async function requestCode(address: string) {
    setError(null);
    setInvalid(!isEmail(address));
    if (!isEmail(address)) {
      setStep("email");
      return;
    }
    setPending("code");
    const { error: failed } = await sendCode(address.trim(), locale);
    setPending(null);
    if (failed) {
      setError(authErrorKey(failed));
      return;
    }
    setEmail(address.trim());
    setStep("code");
  }

  function onEmailSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!pending) void requestCode(email);
  }

  return (
    <Dialog open={open} dismissible={false}>
      <DialogContent showCloseButton={false} className="sm:max-w-110">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>
            {step === "code"
              ? tAuth.rich("code.lead", { email, b: (chunks) => <b className="font-medium">{chunks}</b> })
              : t("body")}
          </DialogDescription>
        </DialogHeader>

        {step === "email" && (
          <form id="session-expired-email" onSubmit={onEmailSubmit} noValidate>
            <Field name="email" invalid={invalid}>
              <FieldLabel>{tAuth("fields.email")}</FieldLabel>
              <Input
                name="email"
                type="email"
                autoComplete="email"
                inputMode="email"
                autoFocus
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder={tAuth("fields.emailPlaceholder")}
              />
              <FieldError>{invalid ? tAuth("errors.EMAIL_INVALID") : null}</FieldError>
            </Field>
          </form>
        )}

        {step === "code" && <CodeForm bare email={email} onSignedIn={done} onChangeEmail={() => setStep("email")} />}

        {error && <AuthNotice tone="error">{tAuth(`errors.${error}`)}</AuthNotice>}

        {step !== "code" && (
          <DialogFooter>
            {step === "choose" ? (
              <Button
                variant="secondary"
                pending={pending === "code"}
                onClick={() => (known ? void requestCode(known) : setStep("email"))}
              >
                {t("withCode")}
              </Button>
            ) : (
              <Button type="submit" form="session-expired-email" variant="secondary" pending={pending === "code"}>
                {tAuth("signIn.sendCode")}
              </Button>
            )}
            <Button variant="brand" pending={pending === "passkey"} onClick={withPasskey}>
              {t("withPasskey")}
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
