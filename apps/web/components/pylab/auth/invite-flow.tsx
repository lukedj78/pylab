"use client";
import type { AcceptInviteResult } from "@pylab/services";
// A4 of the boards, the valid invite: the email for the new account, then the code (A3) that creates it.
import { useLocale, useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { sendCode } from "@/lib/auth-client";
import { type AuthErrorKey, authErrorKey, isEmail } from "./auth-error";
import { AuthCard, AuthColumn, AuthHeading, AuthNotice } from "./auth-parts";
import { CodeForm } from "./code-form";

type Props = {
  code: string;
  inviterName: string | null;
  /** Where the new account goes once in (a path with its locale). */
  next: string;
  accept: (code: string, email: string) => Promise<AcceptInviteResult>;
};

export function InviteFlow({ code, inviterName, next, accept }: Props) {
  const t = useTranslations("Invite");
  const tAuth = useTranslations("Auth");
  const locale = useLocale();
  const [email, setEmail] = useState("");
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  const [error, setError] = useState<AuthErrorKey | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [pending, setPending] = useState(false);

  if (codeSentTo) {
    return (
      <AuthColumn>
        <AuthHeading
          title={tAuth("code.title")}
          lead={tAuth.rich("code.lead", { email: codeSentTo, b: (chunks) => <b className="font-medium">{chunks}</b> })}
        />
        <CodeForm
          email={codeSentTo}
          onSignedIn={() => window.location.assign(next)}
          onChangeEmail={() => setCodeSentTo(null)}
        />
      </AuthColumn>
    );
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const value = email.trim();
    setError(null);
    setInvalid(!isEmail(value));
    if (!isEmail(value)) return;
    setPending(true);
    const accepted = await accept(code, value).catch(() => "error" as const);
    if (accepted !== "ok") {
      setPending(false);
      if (accepted === "email") setInvalid(true);
      else setError(accepted === "invalid" ? "INVITE_INVALID" : "GENERIC");
      return;
    }
    const { error } = await sendCode(value, locale);
    setPending(false);
    if (error) {
      setError(authErrorKey(error));
      return;
    }
    setCodeSentTo(value);
  }

  return (
    <AuthColumn>
      <AuthCard>
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          <p className="font-mono text-[11px] font-medium tracking-[0.1em] text-muted-foreground uppercase">
            {t("eyebrow")}
          </p>
          <h1 className="text-heading-sm font-bold text-foreground">
            {inviterName ? t("titleFrom", { name: inviterName }) : t("title")}
          </h1>
          <p className="text-body text-muted-foreground">{t("lead")}</p>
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
              placeholder={tAuth("fields.emailPlaceholderNew")}
            />
            <FieldError>{invalid ? tAuth("errors.EMAIL_INVALID") : null}</FieldError>
          </Field>
          <Button type="submit" variant="brand" size="lg" className="w-full" pending={pending}>
            {t("submit")}
          </Button>
        </form>
      </AuthCard>
      {error && <AuthNotice tone="error">{tAuth(`errors.${error}`)}</AuthNotice>}
    </AuthColumn>
  );
}
