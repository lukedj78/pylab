// Every transactional email through the real renderer and copy (@pylab/email-templates `emailPreviews`), in the page's
// language: the HTML in a frame at a phone's and a computer's width, and the plain text beside it. In `next dev`, or to an admin on a build.
import { EMAIL_LOCALES, type EmailLocale, emailPreviews } from "@pylab/email-templates";
import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { LinkButton } from "@/components/pylab/link-button";
import { Icon } from "@/components/ui/icon";
import { requireDevTools } from "@/lib/dev-only";

export const metadata: Metadata = { title: "Email", robots: { index: false, follow: false } };

type Props = { params: Promise<{ locale: string }> };

export default async function EmailsPage({ params }: Props) {
  // The layout guards too, but layout and page render in parallel: this keeps a build from doing any of the work.
  await requireDevTools();
  const { locale } = await params;
  setRequestLocale(locale);
  const emails = (EMAIL_LOCALES as readonly string[]).includes(locale)
    ? await emailPreviews(locale as EmailLocale)
    : [];
  return (
    <main className="mx-auto grid w-full max-w-6xl gap-16 px-4 py-8 sm:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-2">
          <h1 className="text-heading-sm font-bold text-foreground sm:text-[28px] sm:leading-[1.25]">Email</h1>
          <p className="m-0 max-w-2xl text-sm text-muted-foreground">
            Ogni email transazionale con dati finti, nella lingua della pagina. Cambia /it o /en nell'indirizzo per
            l'altra lingua.
          </p>
        </div>
        <LinkButton href="/dev" variant="ghost" size="sm">
          <Icon name="arrow-left" />
          Strumenti dev
        </LinkButton>
      </header>
      {emails.map(({ id, name, message }) => (
        <section key={id} aria-labelledby={`${id}-title`} className="grid gap-4">
          <header className="grid gap-1 border-b border-border-muted pb-3">
            <h2 id={`${id}-title`} className="m-0 text-heading-sm">
              {name}
            </h2>
            <p className="m-0 text-sm text-muted-foreground">
              Oggetto: <span className="text-foreground">{message.subject}</span>
            </p>
          </header>
          <div className="flex flex-wrap items-start gap-6">
            <iframe
              title={`${name}: telefono`}
              srcDoc={message.html}
              sandbox=""
              className="h-[640px] w-[375px] rounded-(--radius-surface) border border-border bg-white"
            />
            <iframe
              title={`${name}: computer`}
              srcDoc={message.html}
              sandbox=""
              className="h-[640px] min-w-0 flex-1 basis-[600px] rounded-(--radius-surface) border border-border bg-white"
            />
          </div>
          <pre className="m-0 overflow-auto rounded-(--radius-surface) border border-border bg-card p-4 font-mono text-sm whitespace-pre-wrap">
            {message.text}
          </pre>
        </section>
      ))}
    </main>
  );
}
