import { getTranslations } from "next-intl/server";
import type { CSSProperties } from "react";
import { LinkButton } from "@/components/pylab/link-button";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { Reveal } from "./reveal";

const LEVELS = ["P1", "P2", "P3", "P4", "P5"] as const;
const ON_DARK_SECONDARY =
  "border border-[#45556c] bg-transparent text-[#f1f5f9] not-data-disabled:hover:bg-[#1d293d] not-data-disabled:hover:text-[#f1f5f9]";

/** The mark on the night hero: the prompt tile in cyan and the name in white. */
function HeroMark() {
  return (
    <Link href="/" aria-label="PyLab" className="inline-flex items-center gap-2 rounded-sm text-[#f1f5f9] no-underline">
      <span
        aria-hidden="true"
        className="grid size-6 place-items-center rounded-sm bg-brand font-mono text-[11px] leading-none font-bold text-brand-foreground"
      >
        {">_"}
      </span>
      <span className="font-mono text-[18px] leading-none font-bold">PyLab</span>
    </Link>
  );
}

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

/** Each typed line: its length in characters (the typing runs in `steps(n)`) and when it starts. */
function TypedLine({ n, at, children }: { n: number; at: number; children: React.ReactNode }) {
  return (
    <span className="home-type" style={{ "--n": n, "--at": `${at}ms` } as CSSProperties}>
      {children}
    </span>
  );
}

/** The four demo lines, when each starts typing (30ms a character) and when the typing is done. */
function typingPlan(fn: string, arg: string) {
  const lines = [
    `def ${fn}(${arg}):`,
    `    if not ${arg}:`,
    "        return 0",
    `    return sum(${arg}) / len(${arg})`,
  ];
  let at = 600;
  const starts = lines.map((line) => {
    const start = at;
    at += line.length * 30 + 80;
    return start;
  });
  return { lines, starts, done: at };
}

/** The lesson that writes itself (H2 · A): four lines typed one after the other, then three tests turn green. */
async function CodeDemo() {
  const t = await getTranslations("Landing.code");
  const fn = t("fn");
  const { lines, starts } = typingPlan(fn, t("arg"));
  const tests = [`${fn}([6, 8]) == 7`, `${fn}([10]) == 10`, `${fn}([]) == 0`];
  return (
    <div
      aria-hidden="true"
      className="home-code overflow-hidden rounded-[14px] border border-[#314158] bg-[#1d293d] shadow-[0_30px_60px_-12px_rgba(0,0,0,0.5)]"
    >
      <div className="flex h-10 items-center justify-between border-b border-[#314158] px-4 font-mono">
        <span className="text-[12px] text-[#90a1b9]">{t("file")}</span>
        <span className="rounded-sm bg-[#0f172a] px-2 py-0.5 text-[11px] font-medium text-[#74d4ff]">{t("tag")}</span>
      </div>
      <pre className="overflow-x-auto px-[18px] pt-[18px] pb-1.5 font-mono text-[13px] leading-[1.75] text-[#e2e8f0] sm:text-[15px]">
        <code className="flex flex-col">
          {lines.map((line, i) => (
            <span key={line} className="flex">
              <span className="mr-3.5 inline-block w-[22px] flex-none text-right text-[#62748e]">{i + 1}</span>
              <TypedLine n={line.length} at={starts[i] ?? 0}>
                <Highlighted line={line} fn={fn} />
              </TypedLine>
            </span>
          ))}
        </code>
      </pre>
      <div className="mx-[18px] mt-3 mb-[18px] flex flex-col gap-2 border-t border-[#314158] pt-3.5 font-mono">
        <div className="text-[11px] font-medium tracking-[0.1em] text-[#90a1b9] uppercase">{t("tests")}</div>
        {tests.map((test, i) => (
          <div
            key={test}
            className="home-test flex items-center gap-2.5 text-[13px] text-[#e2e8f0]"
            style={{ "--i": i } as CSSProperties}
          >
            <span className="grid size-5 flex-none place-items-center rounded-full bg-[#008236] text-white">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="size-3"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M5 12.5l4.5 4.5L19 7" />
              </svg>
            </span>
            {test}
          </div>
        ))}
      </div>
    </div>
  );
}

/** A small Python highlighter for the four demo lines: keywords, the function name and numbers. */
function Highlighted({ line, fn }: { line: string; fn: string }) {
  const parts = line.split(/(\bdef\b|\bif not\b|\breturn\b|\b\d+\b)/);
  return (
    <>
      {parts.map((part, i) => {
        const key = `${i}-${part}`;
        if (part === "def" || part === "if not" || part === "return")
          return (
            <span key={key} className="font-medium text-[#c4b4ff]">
              {part}
            </span>
          );
        if (/^\d+$/.test(part))
          return (
            <span key={key} className="text-[#ffd230]">
              {part}
            </span>
          );
        if (part.startsWith(` ${fn}(`))
          return (
            <span key={key}>
              {" "}
              <span className="text-[#74d4ff]">{fn}</span>
              {part.slice(fn.length + 1)}
            </span>
          );
        return <span key={key}>{part}</span>;
      })}
    </>
  );
}

/** The night hero: header, the promise, the two ways in, the lesson that writes itself, and the P1–P5 rail. */
export async function HomeHero() {
  const t = await getTranslations("Landing");
  // When the typing ends: the tests (inside the demo) and the P1–P5 rail (beside it) both wait for it.
  const { done } = typingPlan(t("code.fn"), t("code.arg"));
  return (
    <section
      className="home-hero relative overflow-hidden bg-[#0f172a] text-[#f1f5f9]"
      style={{ "--done": `${done}ms` } as CSSProperties}
    >
      <div aria-hidden="true" className="home-dots absolute inset-0" />
      <header className="relative mx-auto flex h-16 w-full max-w-[75rem] items-center gap-10 px-5 sm:h-[72px] sm:px-8">
        <HeroMark />
        <nav aria-label={t("nav.label")} className="hidden gap-7 text-[15px] font-medium sm:flex">
          <a href="#livelli" className="text-[#cad5e2] no-underline hover:text-white">
            {t("nav.levels")}
          </a>
          <a href="#come-funziona" className="text-[#cad5e2] no-underline hover:text-white">
            {t("nav.how")}
          </a>
        </nav>
        <span className="flex-1" />
        <Link
          href="/sign-in"
          className="flex min-h-11 items-center text-[15px] font-medium text-[#f1f5f9] no-underline hover:underline"
        >
          {t("signIn")}
        </Link>
      </header>
      <div className="relative mx-auto grid w-full max-w-[75rem] items-center gap-10 px-5 pt-7 pb-12 sm:px-8 lg:grid-cols-[minmax(0,1fr)_30rem] lg:gap-16 lg:pt-[72px] lg:pb-24">
        <div className="flex flex-col gap-5 lg:gap-6">
          <span className="home-rise flex items-center gap-2 self-start rounded-full border border-[#314158] px-2.5 py-1 font-mono text-[11px] font-medium tracking-[0.06em] text-[#74d4ff] uppercase sm:text-[12px]">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-brand" />
            {t("eyebrow")}
          </span>
          <h1 className="home-rise m-0 text-[40px] leading-[1.1] font-bold tracking-[-0.025em] sm:text-[64px] sm:leading-[1.08]">
            {t("titleLine1")} <span className="block text-brand">{t("titleLine2")}</span>
          </h1>
          <p
            className="home-rise m-0 max-w-[34rem] text-[17px] leading-[1.55] text-[#cad5e2] sm:text-[20px]"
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
              className={cn("w-full sm:w-auto", ON_DARK_SECONDARY)}
            >
              {t("signIn")}
            </LinkButton>
          </div>
          <p
            className="home-rise m-0 text-[13px] text-[#90a1b9] sm:text-[14px]"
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
        <ol className="m-0 grid list-none gap-8 p-0 lg:grid-cols-3 lg:gap-12">
          {steps.map((step, i) => (
            <li key={step} className="home-item flex flex-col gap-3" style={{ "--i": i } as CSSProperties}>
              <span className="grid size-9 place-items-center rounded-[10px] bg-brand-soft font-mono text-[14px] font-bold text-link">
                {String(i + 1).padStart(2, "0")}
              </span>
              <h3 className="m-0 text-[20px] leading-[1.3] font-bold text-foreground">{t(`${step}.title`)}</h3>
              <p className="m-0 text-[16px] leading-[1.6] text-muted-foreground">{t(`${step}.text`)}</p>
            </li>
          ))}
        </ol>
      </Reveal>
    </section>
  );
}

/** The closing call: the two ways in again, and the footer. */
export async function HomeCta() {
  const t = await getTranslations("Landing");
  return (
    <section className="bg-[#0f172a] text-[#f1f5f9]">
      <div className="mx-auto flex w-full max-w-[75rem] flex-col gap-4 px-5 pt-14 pb-8 sm:px-8 lg:flex-row lg:items-center lg:justify-between lg:gap-12 lg:py-[88px]">
        <div className="flex flex-col gap-3">
          <h2 className="m-0 text-[28px] leading-[1.2] font-bold tracking-[-0.02em] lg:text-[40px]">
            {t("cta.title")}
          </h2>
          <p className="m-0 text-[16px] text-[#cad5e2] lg:text-[18px]">{t("cta.lead")}</p>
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
            className={cn("w-full sm:w-auto", ON_DARK_SECONDARY)}
          >
            {t("signIn")}
          </LinkButton>
        </div>
      </div>
      <footer className="mx-auto w-full max-w-[75rem] border-t border-[#1d293d] px-5 py-6 text-[13px] text-[#90a1b9] sm:px-8 sm:text-[14px]">
        {t("footer")}
      </footer>
    </section>
  );
}
