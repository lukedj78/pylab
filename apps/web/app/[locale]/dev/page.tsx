// The developer tools of a local `next dev`: the showcase of the design system and the email previews.
import { setRequestLocale } from "next-intl/server";
import { LinkButton } from "@/components/pylab/link-button";
import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { requireDevTools } from "@/lib/dev-only";

const TOOLS = [
  {
    href: "/dev/showcase",
    title: "Showcase",
    icon: "layout-dashboard",
    body: "Token, primitive del kit con varianti e stati, editor di codice e componenti PyLab su dati finti, in chiaro e in scuro.",
  },
  {
    href: "/dev/emails",
    title: "Email",
    icon: "mail",
    body: "Ogni email transazionale (codice d'accesso, invito, benvenuto) in HTML e in testo semplice, con il renderer vero.",
  },
] as const;

type Props = { params: Promise<{ locale: string }> };

export default async function DevPage({ params }: Props) {
  // The layout guards too, but layout and page render in parallel: this keeps a build from doing any of the work.
  await requireDevTools();
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-8 sm:py-12">
      <nav aria-label="Percorso" className="mb-4">
        <LinkButton href="/app/admin" variant="ghost" size="sm">
          <Icon name="arrow-left" />
          Admin
        </LinkButton>
      </nav>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-heading-sm font-bold text-foreground sm:text-[28px] sm:leading-[1.25]">Strumenti dev</h1>
      </div>
      <p className="m-0 mb-6 text-sm text-muted-foreground">
        In next dev per tutti; in produzione solo per gli admin, 404 per chiunque altro.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        {TOOLS.map((tool) => (
          <Card key={tool.href} className="gap-3" data-testid={`dev-tool-${tool.title.toLowerCase()}`}>
            <Icon name={tool.icon} className="text-brand" />
            <div className="grid gap-1">
              <h2 className="m-0 font-mono text-caption uppercase tracking-[0.18em] text-muted-foreground">
                {tool.title}
              </h2>
              <p className="m-0 text-sm text-muted-foreground">{tool.body}</p>
            </div>
            <div>
              <LinkButton href={tool.href} variant="outline">
                Apri
              </LinkButton>
            </div>
          </Card>
        ))}
      </div>
    </main>
  );
}
