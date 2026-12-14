"use client";
// A3 of the boards: the six digits from the email, with paste (the whole code fills the boxes), a new code, the tries
// left and a way back to change the address. Used by the sign-in page, the invite page and the session-expired dialog.
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { authClient, sendCode } from "@/lib/auth-client";
import { type AuthErrorKey, authErrorKey } from "./auth-error";
import { AuthNotice } from "./auth-parts";
import { createCodeSubmitter } from "./code-submitter";

/** Tries a code has (packages/auth, allowedAttempts): the page counts them down as Better Auth does. */
export const CODE_TRIES = 3;

type Props = {
  email: string;
  /** Called once the code signed the person in; the button keeps its spinner until the caller moves on. */
  onSignedIn: () => void;
  onChangeEmail: () => void;
  /** Inside a dialog: no card of its own. */
  bare?: boolean;
};

type Notice = { kind: "error"; key: AuthErrorKey } | { kind: "wrong"; left: number } | { kind: "resent" } | null;

export function CodeForm({ email, onSignedIn, onChangeEmail, bare = false }: Props) {
  const t = useTranslations("Auth");
  const locale = useLocale();
  const [otp, setOtp] = useState("");
  const [notice, setNotice] = useState<Notice>(null);
  const [pending, setPending] = useState(false);
  const [resending, setResending] = useState(false);
  const [left, setLeft] = useState(CODE_TRIES);
  const form = useRef<HTMLFormElement>(null);

  // Read by the submitter, which is made once: the latest values, not the first render's.
  const latest = useRef({ email, onSignedIn, left });
  latest.current = { email, onSignedIn, left };
  const failure = useRef<AuthErrorKey>("GENERIC");

  const [submitter] = useState(() =>
    createCodeSubmitter({
      verify: async (code) => {
        setPending(true);
        setNotice(null);
        const result = await authClient.signIn.emailOtp({ email: latest.current.email, otp: code });
        if (result.error) failure.current = authErrorKey(result.error);
        return !result.error;
      },
      onSuccess: () => latest.current.onSignedIn(),
      onFailure: () => {
        setPending(false);
        setOtp("");
        if (failure.current === "INVALID_OTP") {
          const remaining = Math.max(0, latest.current.left - 1);
          setLeft(remaining);
          setNotice(remaining > 0 ? { kind: "wrong", left: remaining } : { kind: "error", key: "TOO_MANY_ATTEMPTS" });
        } else {
          if (failure.current === "TOO_MANY_ATTEMPTS" || failure.current === "OTP_EXPIRED") setLeft(0);
          setNotice({ kind: "error", key: failure.current });
        }
      },
    }),
  );

  async function resend() {
    if (resending) return;
    setResending(true);
    setNotice(null);
    const { error } = await sendCode(email, locale);
    setResending(false);
    if (error) {
      setNotice({ kind: "error", key: authErrorKey(error) });
      return;
    }
    setOtp("");
    setLeft(CODE_TRIES);
    setNotice({ kind: "resent" });
  }

  const spent = left === 0;
  const body = (
    <>
      <InputOTP
        maxLength={6}
        pattern="digits"
        inputMode="numeric"
        autoComplete="one-time-code"
        autoFocus
        aria-label={t("code.label")}
        aria-invalid={otp === "" && (notice?.kind === "wrong" || notice?.kind === "error") ? true : undefined}
        disabled={spent}
        value={otp}
        className="w-full"
        onValueChange={(value: string) => {
          setOtp(value);
          // The sixth digit (typed or pasted) sends the code; a second submit while the first is checked is dropped.
          if (value.length === 6) setTimeout(() => form.current?.requestSubmit(), 0);
        }}
      >
        <InputOTPGroup className="w-full justify-between">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <InputOTPSlot key={i} index={i} />
          ))}
        </InputOTPGroup>
      </InputOTP>
      <Button
        type="submit"
        variant="brand"
        size="lg"
        className="w-full"
        pending={pending}
        disabled={spent || otp.length !== 6}
      >
        {t("code.submit")}
      </Button>
      <div className="flex items-center justify-between gap-4">
        <Button type="button" variant="link" size="inline" className="text-sm" pending={resending} onClick={resend}>
          {t("code.resend")}
        </Button>
        <Button
          type="button"
          variant="link"
          size="inline"
          className="text-sm text-muted-foreground decoration-current/40"
          onClick={onChangeEmail}
        >
          {t("code.changeEmail")}
        </Button>
      </div>
    </>
  );

  return (
    <form
      ref={form}
      noValidate
      className="flex flex-col gap-6"
      onSubmit={async (event) => {
        event.preventDefault();
        if (otp.length !== 6 || spent) return;
        await submitter.submit(otp);
      }}
    >
      {bare ? (
        <div className="flex flex-col gap-4">{body}</div>
      ) : (
        <div className="flex flex-col gap-4 rounded-surface border border-halo bg-card p-6">{body}</div>
      )}
      {notice?.kind === "wrong" && <AuthNotice tone="error">{t("code.wrong", { left: notice.left })}</AuthNotice>}
      {notice?.kind === "error" && <AuthNotice tone="error">{t(`errors.${notice.key}`)}</AuthNotice>}
      {notice?.kind === "resent" && <AuthNotice tone="success">{t("code.resent")}</AuthNotice>}
    </form>
  );
}
