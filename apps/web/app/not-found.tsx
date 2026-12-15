// A first segment that is no locale (a path with a dot, an unknown /api route, which the proxy leaves alone): the root
// layout only passes its children through, so this draws its own document, in English and in PyLab's theme (the
// chosen or the system's, as everywhere else). Every other unknown path reaches [locale]/[...rest] and gets the
// localized not-found page.
import { NextIntlClientProvider } from "next-intl";
import { LinkButton } from "@/components/pylab/link-button";
import { SystemPage } from "@/components/system/system-page";
import { APPLY_THEME_SCRIPT } from "@/lib/theme";
import en from "@/messages/en.json";
import "@/lib/ui-agent-fonts";
import "./pylab-fonts.css";
import "./globals.css";

export default function RootNotFound() {
  const t = en.System;
  return (
    <html lang="en" data-theme="pylab" suppressHydrationWarning>
      <head>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: a fixed script (lib/theme.ts), no input in it. */}
        <script dangerouslySetInnerHTML={{ __html: APPLY_THEME_SCRIPT }} />
      </head>
      <body>
        <NextIntlClientProvider locale="en" messages={en}>
          <SystemPage signIn={t.signIn} code={t.notFound.code} title={t.notFound.title}>
            <p className="text-body text-muted-foreground">{t.notFound.body}</p>
            <LinkButton href="/app" variant="brand" size="lg">
              {t.notFound.back}
            </LinkButton>
          </SystemPage>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
