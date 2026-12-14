import { getTranslations } from "next-intl/server";
import { LinkButton } from "@/components/pylab/link-button";
import { Wordmark } from "@/components/pylab/wordmark";
import { Card } from "@/components/ui/card";

/**
 * X5, access denied (403): a signed-in person opened a page their role does not allow (the admin area). Says so in
 * plain words, in Python's own terms, and leads back to Today.
 */
export default async function Forbidden() {
  const t = await getTranslations("Forbidden");
  return (
    <div className="flex min-h-dvh flex-col bg-page">
      <header className="flex h-14 flex-none items-center border-b border-border-muted bg-background px-4 sm:px-6">
        <Wordmark href="/app" />
      </header>
      <main className="flex flex-1 flex-col px-4 pt-10 pb-16 sm:items-center sm:justify-center sm:pt-0">
        <div className="flex w-full flex-col items-start gap-5 sm:max-w-130">
          <Card className="px-5 py-4">
            <code className="font-mono text-sm leading-[1.8] whitespace-pre-line text-destructive">
              {"PermissionError: [Errno 13]\n/app/admin"}
            </code>
          </Card>
          <h1 className="text-heading-sm font-bold text-foreground sm:text-[28px] sm:leading-[1.25]">{t("title")}</h1>
          <p className="text-body text-muted-foreground">{t("body")}</p>
          <LinkButton href="/app" variant="brand" size="lg">
            {t("back")}
          </LinkButton>
        </div>
      </main>
    </div>
  );
}
