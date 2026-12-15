"use client";
import { useTranslations } from "next-intl";
import { LinkButton } from "@/components/pylab/link-button";
import { Button } from "@/components/ui/button";
import { SystemPage } from "./system-page";

/**
 * X2: what every route group's error boundary shows. The work is saved (every answer is stored as it is made), so
 * the person can try again; the digest is the code that finds the report in the logs, never the error's own text.
 */
export function ServerErrorPage({
  error,
  retry,
  bare = false,
  signedIn = false,
}: {
  error: unknown;
  retry: () => void;
  bare?: boolean;
  /** Inside the signed-in app: no "Sign in" link. */
  signedIn?: boolean;
}) {
  const t = useTranslations("System");
  const thrown = (error as { digest?: unknown } | null)?.digest;
  const digest = typeof thrown === "string" ? thrown : null;
  return (
    <SystemPage
      bare={bare}
      signIn={signedIn ? undefined : t("signIn")}
      code={t("error.code")}
      title={t("error.title")}
      footer={digest ? t("error.digest", { digest }) : null}
    >
      <p className="text-body text-muted-foreground">{t("error.body")}</p>
      <div className="flex flex-wrap gap-3">
        <Button variant="brand" size="lg" onClick={() => retry()}>
          {t("error.retry")}
        </Button>
        <LinkButton href="/app" variant="outline" size="lg">
          {t("error.back")}
        </LinkButton>
      </div>
    </SystemPage>
  );
}
