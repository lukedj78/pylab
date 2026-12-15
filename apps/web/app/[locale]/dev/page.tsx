// The developer tools of a local `next dev`: the showcase of the design system and the email previews.
import { setRequestLocale } from "next-intl/server";
import { LinkButton } from "@/components/pylab/link-button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireDevTools } from "@/lib/dev-only";

const TOOLS = [
  {
    href: "/dev/showcase",
    title: "Showcase",
    body: "Token, primitive del kit con varianti e stati, editor di codice e componenti PyLab su dati finti, in chiaro e in scuro.",
  },
  {
    href: "/dev/emails",
    title: "Email",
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
    <main className="mx-auto grid w-full max-w-3xl gap-6 px-4 py-12 sm:px-8">
      <header className="grid gap-2">
        <h1 className="text-3xl">Strumenti dev</h1>
        <p className="text-muted-foreground">
          In next dev per tutti; in produzione solo per gli admin, 404 per chiunque altro.
        </p>
      </header>
      {TOOLS.map((tool) => (
        <Card key={tool.href}>
          <CardHeader>
            {/* biome-ignore lint/a11y/useHeadingContent: the render prop receives the title as children */}
            <CardTitle render={<h2 />}>{tool.title}</CardTitle>
            <CardDescription>{tool.body}</CardDescription>
          </CardHeader>
          <CardContent>
            <LinkButton href={tool.href} variant="outline">
              Apri
            </LinkButton>
          </CardContent>
        </Card>
      ))}
    </main>
  );
}
