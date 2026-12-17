// Every piece of PyLab's interface on one page, to see the design system and how each component behaves: the tokens of
// the theme, the kit's primitives with their variants and states, the code kit, PyLab's own components and the exam
// card in each of its states, all on mock data (no database, no model call). Open in a local `next dev`; on a build only
// to an admin (the dev layout and lib/dev-only.ts).
import type { ExamCard } from "@pylab/services";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { setRequestLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { ThemeSwitch } from "@/components/account/preference-switches";
import { PylabComponents } from "@/components/dev/pylab-components";
import { DesignSystemShowcase } from "@/components/dev/showcase";
import { Tokens } from "@/components/dev/tokens";
import { PathExamCard } from "@/components/path/exam-card";
import { LinkButton } from "@/components/pylab/link-button";
import { Icon } from "@/components/ui/icon";
import { requireDevTools } from "@/lib/dev-only";
import { THEME_COOKIE, themeOf } from "@/lib/theme";

export const metadata: Metadata = { title: "Showcase", robots: { index: false, follow: false } };

type Props = { params: Promise<{ locale: string }> };

const SECTIONS = [
  { id: "tokens", title: "Token" },
  { id: "primitives", title: "Primitive" },
  { id: "pylab", title: "Componenti PyLab" },
  { id: "exam", title: "Card esame" },
] as const;

/** The exam card in every state it can show on the path (board D1). */
const EXAM_CARDS: Exclude<ExamCard, { kind: "none" }>[] = [
  {
    kind: "locked",
    band: "P2",
    readiness: { objectives: { covered: 4, total: 9 }, modules: { done: 3, total: 5 }, ready: false },
  },
  { kind: "ready", band: "P2", retake: false, objectives: { covered: 9, total: 9 } },
  { kind: "in_progress", band: "P2" },
  { kind: "retry", band: "P2", opensOn: new Date("2026-12-22T09:00:00Z"), sessionsMissing: 2 },
  { kind: "passed", band: "P2", earned: "P3", completed: false },
  { kind: "soon", band: "P5" },
];

function ShowcaseSection({
  id,
  title,
  lead,
  children,
}: {
  id: string;
  title: string;
  lead: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="grid scroll-mt-24 gap-8">
      <header className="grid gap-2 border-b border-border-muted pb-4">
        <h2 id={`${id}-title`} className="m-0 text-heading">
          {title}
        </h2>
        <p className="m-0 max-w-2xl text-sm text-muted-foreground">{lead}</p>
      </header>
      {children}
    </section>
  );
}

export default async function ShowcasePage({ params }: Props) {
  // The layout guards too, but layout and page render in parallel: this keeps a build from doing any of the work.
  await requireDevTools();
  const { locale } = await params;
  setRequestLocale(locale);
  const theme = themeOf((await cookies()).get(THEME_COOKIE)?.value);

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <nav
        aria-label="Sezioni"
        className="sticky top-0 z-10 border-b border-border-muted bg-(--header) backdrop-blur-(--blur-backdrop)"
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-1 px-4 py-2 sm:px-8">
          {SECTIONS.map((section) => (
            <LinkButton key={section.id} href={`#${section.id}`} variant="ghost" size="sm">
              {section.title}
            </LinkButton>
          ))}
          <span className="ms-auto">
            <ThemeSwitch initial={theme} />
          </span>
        </div>
      </nav>

      <main className="mx-auto grid w-full max-w-6xl gap-24 px-4 py-8 sm:px-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="grid gap-2">
            <h1 className="text-heading-sm font-bold text-foreground sm:text-[28px] sm:leading-[1.25]">Showcase</h1>
            <p className="m-0 max-w-2xl text-muted-foreground">
              Token, componenti e stati di PyLab su dati finti: in next dev per tutti, in produzione solo per gli admin.
            </p>
          </div>
          <LinkButton href="/dev" variant="ghost" size="sm">
            <Icon name="arrow-left" />
            Strumenti dev
          </LinkButton>
        </header>

        <ShowcaseSection
          id="tokens"
          title="Token"
          lead="Le variabili CSS del tema PyLab (app/globals.css, DESIGN.md) con il valore che il browser risolve adesso: cambia tema per vederle in scuro."
        >
          <Tokens />
        </ShowcaseSection>

        <ShowcaseSection
          id="primitives"
          title="Primitive"
          lead="Il kit di components/ui: ogni componente con varianti, taglie e stati, più l'editor di codice con Esegui, test, console, traceback e diff."
        >
          <DesignSystemShowcase />
        </ShowcaseSection>

        <ShowcaseSection
          id="pylab"
          title="Componenti PyLab"
          lead="I componenti propri di PyLab (le lacune del kit in DESIGN.md) in ciascuno dei loro stati: timbri dei traguardi, percorso, settimane, numeri che rotolano, sessione scaduta."
        >
          <PylabComponents />
        </ShowcaseSection>

        <ShowcaseSection
          id="exam"
          title="Card esame"
          lead="La card dell'esame sul percorso (tavola D1) in ogni stato: bloccata, pronta, in corso, da ritentare, superata, in arrivo."
        >
          <div className="grid gap-4">
            {EXAM_CARDS.map((card) => (
              <PathExamCard key={card.kind} card={card} />
            ))}
          </div>
        </ShowcaseSection>
      </main>
    </div>
  );
}
