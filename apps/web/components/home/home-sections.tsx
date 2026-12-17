import { getTranslations } from "next-intl/server";
import type { CSSProperties } from "react";
import { LinkButton } from "@/components/pylab/link-button";
import { Wordmark } from "@/components/pylab/wordmark";
import { Badge, BadgeDot } from "@/components/ui/badge";
import { CodeWindow } from "@/components/ui/code-window";
import { codeTypingPlan } from "@/components/ui/code-window-plan";
import { NumberedStep, NumberedSteps } from "@/components/ui/numbered-step";
import { Link } from "@/i18n/navigation";
import { Reveal } from "./reveal";

const LEVELS = ["P1", "P2", "P3", "P4", "P5"] as const;
/** The night bands (the hero and the closing call): the design's dark tokens, whatever the page around is (globals.css, `.home-night`). */
const NIGHT = "home-night dark bg-background text-foreground";

function Arrow() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

/** The four lines of the demo, in the lesson's own words (the function and its argument come from the messages). */
function demoLines(fn: string, arg: string) {
  return [`def ${fn}(${arg}):`, `    if not ${arg}:`, "        return 0", `    return sum(${arg}) / len(${arg})`];
}

/** The lesson that writes itself (H2 · A): four lines typed one after the other, then three tests turn green. */
async function CodeDemo() {
  const t = await getTranslations("Landing.code");
  const fn = t("fn");
  return (
    <CodeWindow
      aria-hidden="true"
      file={t("file")}
      tag={
        <Badge variant="info" shape="square" size="sm" className="font-mono">
          {t("tag")}
        </Badge>
      }
      lines={demoLines(fn, t("arg"))}
      testsTitle={t("tests")}
      tests={[`${fn}([6, 8]) == 7`, `${fn}([10]) == 10`, `${fn}([]) == 0`]}
    />
  );
}

/** The night hero: header, the promise, the two ways in, the lesson that writes itself, and the P1–P5 rail. */
export async function HomeHero() {
  const t = await getTranslations("Landing");
  // When the typing ends: the tests (inside the demo) and the P1–P5 rail (beside it) both wait for it.
  const { done } = codeTypingPlan(demoLines(t("code.fn"), t("code.arg")));
  return (
    <section
      data-theme="pylab"
      className={`${NIGHT} home-hero relative overflow-hidden`}
      style={{ "--done": `${done}ms` } as CSSProperties}
    >
      <div aria-hidden="true" className="home-dots absolute inset-0" />
      <header className="relative mx-auto flex h-16 w-full max-w-[75rem] items-center gap-10 px-5 sm:h-[72px] sm:px-8">
        <Wordmark tile="brand" />
        <nav aria-label={t("nav.label")} className="hidden gap-7 text-[15px] font-medium sm:flex">
          <a href="#livelli" className="text-muted-foreground no-underline hover:text-foreground">
            {t("nav.levels")}
          </a>
          <a href="#come-funziona" className="text-muted-foreground no-underline hover:text-foreground">
            {t("nav.how")}
          </a>
        </nav>
        <span className="flex-1" />
        <Link
          href="/sign-in"
          className="flex min-h-11 items-center text-[15px] font-medium text-foreground no-underline hover:underline"
        >
          {t("signIn")}
        </Link>
      </header>
      <div className="relative mx-auto grid w-full max-w-[75rem] items-center gap-10 px-5 pt-7 pb-12 sm:px-8 lg:grid-cols-[minmax(0,1fr)_30rem] lg:gap-16 lg:pt-[72px] lg:pb-24">
        <div className="flex flex-col gap-5 lg:gap-6">
          <Badge
            variant="outline"
            shape="round"
            className="home-rise gap-2 self-start border-border-muted py-1 font-mono text-[11px] font-medium tracking-[0.06em] text-link [text-transform:uppercase] sm:text-caption"
          >
            <BadgeDot className="text-brand after:hidden" />
            {t("eyebrow")}
          </Badge>
          <h1 className="home-rise m-0 text-[40px] leading-[1.1] font-bold tracking-[-0.025em] sm:text-[64px] sm:leading-[1.08]">
            {t("titleLine1")} <span className="block text-brand">{t("titleLine2")}</span>
          </h1>
          <p
            className="home-rise m-0 max-w-[34rem] text-[17px] leading-[1.55] text-muted-foreground sm:text-[20px]"
            style={{ "--rise": 1 } as CSSProperties}
          >
            {t("lead")}
          </p>
          <div
            className="home-rise mt-1 flex flex-col gap-2.5 sm:mt-2 sm:flex-row sm:gap-3"
            style={{ "--rise": 2 } as CSSProperties}
          >
            <LinkButton href="/invite" variant="brand" size="lg" className="w-full sm:w-auto">
              {t("haveInvite")}
              <Arrow />
            </LinkButton>
            <LinkButton
              href="/sign-in"
              variant="secondary"
              size="lg"
              className="w-full bg-transparent not-data-disabled:hover:bg-card sm:w-auto"
            >
              {t("signIn")}
            </LinkButton>
          </div>
          <p
            className="home-rise m-0 text-[13px] text-subtle-foreground sm:text-[14px]"
            style={{ "--rise": 2 } as CSSProperties}
          >
            {t("inviteOnly")}
          </p>
        </div>
        <CodeDemo />
      </div>
      <div
        aria-hidden="true"
        className="relative mx-auto hidden w-full max-w-[75rem] items-center px-8 pb-10 font-mono text-[13px] font-bold text-brand sm:flex"
      >
        {LEVELS.map((level, i) => (
          <span key={level} className="contents">
            <span>{level}</span>
            {i < LEVELS.length - 1 && (
              <span className="home-rail mx-3.5 h-0.5 flex-1 bg-brand/60" style={{ "--i": i } as CSSProperties} />
            )}
          </span>
        ))}
      </div>
    </section>
  );
}

/** How it works: the placement test, the lessons, the exam. */
export async function HomeHow() {
  const t = await getTranslations("Landing.how");
  const steps = ["s1", "s2", "s3"] as const;
  return (
    <section id="come-funziona" className="scroll-mt-4 border-y border-border-muted bg-card">
      <Reveal className="home-reveal mx-auto flex w-full max-w-[75rem] flex-col gap-8 px-5 py-14 sm:px-8 lg:gap-10 lg:py-[88px]">
        <div className="flex flex-col gap-2.5 lg:gap-3">
          <div className="font-mono text-[12px] font-medium tracking-[0.1em] text-muted-foreground uppercase">
            {t("eyebrow")}
          </div>
          <h2 className="m-0 text-[30px] leading-[1.15] font-bold tracking-[-0.02em] text-foreground lg:text-[44px]">
            {t("title")}
          </h2>
        </div>
        <NumberedSteps>
          {steps.map((step, i) => (
            <NumberedStep
              key={step}
              number={i + 1}
              title={t(`${step}.title`)}
              className="home-item"
              style={{ "--i": i } as CSSProperties}
            >
              {t(`${step}.text`)}
            </NumberedStep>
          ))}
        </NumberedSteps>
      </Reveal>
    </section>
  );
}

/** The closing call: the two ways in again, and the footer. */
export async function HomeCta() {
  const t = await getTranslations("Landing");
  return (
    <section data-theme="pylab" className={NIGHT}>
      <div className="mx-auto flex w-full max-w-[75rem] flex-col gap-4 px-5 pt-14 pb-8 sm:px-8 lg:flex-row lg:items-center lg:justify-between lg:gap-12 lg:py-[88px]">
        <div className="flex flex-col gap-3">
          <h2 className="m-0 text-[28px] leading-[1.2] font-bold tracking-[-0.02em] lg:text-[40px]">
            {t("cta.title")}
          </h2>
          <p className="m-0 text-[16px] text-muted-foreground lg:text-[18px]">{t("cta.lead")}</p>
        </div>
        <div className="flex flex-none flex-col gap-2.5 sm:flex-row sm:gap-3">
          <LinkButton href="/invite" variant="brand" size="lg" className="w-full sm:w-auto">
            {t("haveInvite")}
            <Arrow />
          </LinkButton>
          <LinkButton
            href="/sign-in"
            variant="secondary"
            size="lg"
            className="w-full bg-transparent not-data-disabled:hover:bg-card sm:w-auto"
          >
            {t("signIn")}
          </LinkButton>
        </div>
      </div>
      <footer className="mx-auto w-full max-w-[75rem] border-t border-card px-5 py-6 text-[13px] text-subtle-foreground sm:px-8 sm:text-[14px]">
        {t("footer")}
      </footer>
    </section>
  );
}
