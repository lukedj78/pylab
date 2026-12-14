"use client";
// A2 then A3 of the boards: the email for a six-digit code (the main action), or a passkey; then the code.
import { useLocale, useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel, FieldSeparator } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { authClient, sendCode } from "@/lib/auth-client";
import { type AuthErrorKey, authErrorKey, isEmail } from "./auth-error";
import { AuthCard, AuthColumn, AuthHeading, AuthNotice } from "./auth-parts";
import { CodeForm } from "./code-form";

export function SignInFlow({ next }: { next: string }) {
  const t = useTranslations("Auth");
  const locale = useLocale();
  const [email, setEmail] = useState("");
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  const [error, setError] = useState<AuthErrorKey | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [pending, setPending] = useState<"passkey" | "code" | null>(null);

  // Full navigation so the server renders with the new session cookie.
  const enter = () => window.location.assign(next);

  if (codeSentTo) {
    return (
      <AuthColumn>
        <AuthHeading
          title={t("code.title")}
          lead={t.rich("code.lead", { email: codeSentTo, b: (chunks) => <b className="font-medium">{chunks}</b> })}
        />
        <CodeForm email={codeSentTo} onSignedIn={enter} onChangeEmail={() => setCodeSentTo(null)} />
      </AuthColumn>
    );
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
    enter();
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const value = email.trim();
    setError(null);
    setInvalid(!isEmail(value));
    if (!isEmail(value)) return;
    setPending("code");
    const { error } = await sendCode(value, locale);
    setPending(null);
    if (error) {
      setError(authErrorKey(error));
      return;
    }
    setCodeSentTo(value);
  }

  return (
    <AuthColumn>
      <AuthHeading title={t("signIn.title")} lead={t("signIn.lead")} />
      <AuthCard>
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          <Field name="email" invalid={invalid}>
            <FieldLabel>{t("fields.email")}</FieldLabel>
            <Input
              name="email"
              type="email"
              autoComplete="email webauthn"
              inputMode="email"
              autoFocus
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder={t("fields.emailPlaceholder")}
            />
            <FieldError>{invalid ? t("errors.EMAIL_INVALID") : null}</FieldError>
          </Field>
          <Button type="submit" variant="brand" size="lg" className="w-full" pending={pending === "code"}>
            {t("signIn.sendCode")}
          </Button>
        </form>
        <FieldSeparator>{t("signIn.or")}</FieldSeparator>
        <Button
          type="button"
          variant="secondary"
          size="lg"
          className="w-full"
          pending={pending === "passkey"}
          onClick={withPasskey}
        >
          {t("signIn.passkey")}
        </Button>
      </AuthCard>
      {error && <AuthNotice tone="error">{t(`errors.${error}`)}</AuthNotice>}
      <p className="text-center text-sm text-subtle-foreground">{t("signIn.needInvite")}</p>
    </AuthColumn>
  );
}
