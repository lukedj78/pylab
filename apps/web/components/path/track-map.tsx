import type { Band } from "@pylab/contracts";
import type { ReactNode } from "react";
import { StatusRing } from "@/components/path/status-ring";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { type TrackLane, type TrackLine, type TrackNodeKind, TrackRail } from "@/components/ui/track-rail";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

/** A lesson (or a module's project) listed in a band's module. `href` is null for a lesson ahead and for a band ahead. */
export type TrackStep = {
  readonly id: string;
  readonly title: string;
  readonly status: "done" | "current" | "upcoming";
  readonly project: boolean;
  readonly href: string | null;
  /** The step's status in words, for assistive technology. */
  readonly spoken: string;
};

/** A module of a Python band, listed inside the band's card (D1): its steps show for the one in progress and open on a touch for a done one. */
export type TrackBandModule = {
  readonly id: string;
  readonly title: string;
  readonly status: "done" | "current" | "upcoming";
  /** "2/5 lessons", "5/5 lessons · project done", "5 lessons". */
  readonly detail: string;
  readonly steps: readonly TrackStep[];
};

/** The level's exam as a row of its card: a link once it is open or under way. */
export type TrackBandExam = {
  readonly title: string;
  readonly detail: string;
  readonly state: "locked" | "open" | "passed";
  readonly href: string | null;
};

/** A band of the Python line as Percorso draws it: done (exam passed or placed above it), the one in progress, or ahead. */
export type TrackBand = {
  readonly band: Band;
  readonly name: string;
  readonly status: "done" | "current" | "upcoming";
  /** One line under the name: how it was done, where the learner is, or what it covers. */
  readonly detail: string;
  /** The status in words, shown as a tag (nothing for a band ahead). */
  readonly tag: string | null;
  /** The status said to assistive technology when no tag shows it (a band ahead). */
  readonly spoken?: string;
  /** The band's modules, listed inside its card; empty when its lessons are not written yet. */
  readonly modules: readonly TrackBandModule[];
  /** The band's exam, the last stop of its card (only the band in progress has one). */
  readonly exam?: TrackBandExam;
};

/** A module of the AI branch (A1–A5) as Percorso draws it. */
export type TrackModule = {
  readonly id: string;
  /** "A1": the module's code. */
  readonly code: string;
  readonly title: string;
  readonly summary: string;
  readonly status: "locked" | "done" | "current" | "upcoming" | "preparing";
  /** The status shown as a tag (none for a module locked or ahead). */
  readonly state: string | null;
  /** The status in words for the accessible name, always given ("A1 Working with data, locked"). */
  readonly spoken: string;
  readonly optional: string | null;
  /** The lesson to open: the current one, or the first again for a module done. */
  readonly href: string | null;
};

/** The AI exam's card: a link to its page (E1) once it opens, after A4. */
export type TrackExam = {
  readonly title: string;
  readonly summary: string;
  readonly tag: string;
  readonly href?: string | null;
};

export type TrackMapLabels = {
  readonly list: string;
  readonly mainEyebrow: string;
  readonly mainTitle: string;
  readonly mainScale: string;
  readonly aiEyebrow: string;
  readonly aiTitle: string;
  readonly aiMeta: string;
  readonly aiState: string;
  readonly howEyebrow: string;
  readonly how: ReactNode;
  readonly short: ReactNode;
  readonly toOpen: ReactNode | null;
  readonly forkTag: string;
  readonly examCode: string;
  readonly modulesLabel: string;
  readonly todayTag: string;
};

type Props = {
  readonly open: boolean;
  readonly bands: readonly TrackBand[];
  readonly modules: readonly TrackModule[];
  readonly exam: TrackExam;
  readonly labels: TrackMapLabels;
};

const FORK: Band = "P3";
/** A card's tags: at the end of the row, or on a line of their own under the name on a phone (N1, N2 phone). */
const TAGS =
  "flex flex-none flex-wrap items-center justify-end gap-1.5 max-sm:basis-full max-sm:justify-start max-sm:ps-10";
/** A card of the map: code, name and line, tags. */
const CARD =
  "flex min-h-[88px] items-center gap-3.5 rounded-xl border px-5 py-3 max-lg:px-4 max-sm:flex-wrap max-sm:gap-y-1.5";

/** The Python line's half between two bands: green once the band below is done, cyan when it is the one in progress. */
function segment(below: TrackBand | undefined): TrackLine | null {
  if (!below) return null;
  return below.status === "done" ? "done" : below.status === "current" ? "current" : "upcoming";
}

function bandNode(band: TrackBand): TrackNodeKind {
  return band.status;
}

function moduleNode(module: TrackModule): TrackNodeKind {
  switch (module.status) {
    case "locked":
      return "locked";
    case "preparing":
      return "preparing";
    case "done":
      return "branch-done";
    case "current":
      return "branch-current";
    default:
      return "branch-upcoming";
  }
}

function Tag({ children, tone }: { children: ReactNode; tone: "success" | "info" | "violet" | "muted" }) {
  return (
    <Badge
      variant={tone === "success" ? "success" : tone === "info" ? "info" : tone === "violet" ? "violet" : "outline"}
      shape="square"
      className="flex-none font-mono"
    >
      {children}
    </Badge>
  );
}

function StepList({ steps, today }: { steps: readonly TrackStep[]; today: string }) {
  return (
    <ol className="m-0 flex list-none flex-col gap-1 p-0">
      {steps.map((step) => (
        <li
          key={step.id}
          data-testid="path-step"
          aria-current={step.status === "current" ? "step" : undefined}
          className={cn(
            "flex items-center gap-3 rounded-(--radius-sm) px-2.5 py-1.5 text-sm",
            step.status === "current" && "bg-selected font-label",
            step.status === "upcoming" && "text-muted-foreground",
          )}
        >
          <StatusRing status={step.status} square={step.project && step.status !== "done"} size="sm" />
          <span className="min-w-0 flex-1">
            {step.href ? (
              <Link href={step.href} className="text-foreground no-underline hover:underline">
                {step.title}
              </Link>
            ) : (
              step.title
            )}
            <span className="sr-only"> · {step.spoken}</span>
          </span>
          {step.status === "current" ? <span className="font-mono text-caption text-foreground">{today}</span> : null}
        </li>
      ))}
    </ol>
  );
}

const SUMMARY =
  "flex cursor-pointer list-none items-center gap-3 rounded-lg [&::-webkit-details-marker]:hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

function ModuleRow({ module, today }: { module: TrackBandModule; today: string }) {
  const head = (
    <>
      <StatusRing status={module.status} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-heading text-base">{module.title}</span>
        <span className="text-sm text-muted-foreground">{module.detail}</span>
      </span>
    </>
  );
  const common = { "data-testid": "path-module", "data-status": module.status } as const;
  if (module.status === "done" && module.steps.some((step) => step.href)) {
    return (
      <li {...common}>
        <details className="group">
          <summary className={cn(SUMMARY, "py-1")} data-testid="path-module-toggle">
            {head}
            <Icon name="chevron-down" className="text-muted-foreground transition-transform group-open:rotate-180" />
          </summary>
          <div className="mt-1 ps-9">
            <StepList steps={module.steps} today={today} />
          </div>
        </details>
      </li>
    );
  }
  return (
    <li {...common}>
      <div className="flex items-center gap-3 py-1">{head}</div>
      {module.status === "current" ? (
        <div className="mt-1 ps-9">
          <StepList steps={module.steps} today={today} />
        </div>
      ) : null}
    </li>
  );
}

function ExamRow({ exam }: { exam: TrackBandExam }) {
  const body = (
    <>
      <StatusRing
        status={exam.state === "passed" ? "done" : exam.state === "open" ? "current" : "upcoming"}
        square={exam.state !== "passed"}
      />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={cn("font-heading text-base", exam.state === "locked" && "text-muted-foreground")}>
          {exam.title}
        </span>
        <span className="text-sm text-muted-foreground">{exam.detail}</span>
      </span>
    </>
  );
  return (
    <li data-testid="track-band-exam" data-state={exam.state}>
      {exam.href ? (
        <Link
          href={exam.href}
          className="flex items-center gap-3 py-1 text-inherit no-underline hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {body}
        </Link>
      ) : (
        <div className="flex items-center gap-3 py-1">{body}</div>
      )}
    </li>
  );
}

function BandCard({ band, forkTag, labels }: { band: TrackBand; forkTag: string; labels: TrackMapLabels }) {
  const fork = band.band === FORK;
  const expandable = band.modules.length > 0;
  const head = (
    <>
      <span
        className={cn(
          "w-[26px] flex-none font-mono text-caption font-bold",
          band.status === "upcoming" ? "text-muted-foreground" : "text-link",
        )}
      >
        {band.band}
      </span>
      <div className="min-w-0 flex-1">
        <h3
          className={cn(
            "m-0 text-[17px] leading-[1.3] font-bold",
            band.status === "upcoming" ? "text-muted-foreground" : "text-foreground",
          )}
        >
          {band.name}
        </h3>
        <p className="m-0 mt-0.5 text-[13px] leading-[1.4] text-muted-foreground">{band.detail}</p>
      </div>
      {band.spoken ? <span className="sr-only">{band.spoken}</span> : null}
      {band.tag || fork ? (
        <span className={TAGS}>
          {band.tag ? <Tag tone={band.status === "done" ? "success" : "info"}>{band.tag}</Tag> : null}
          {fork ? <Tag tone="violet">{forkTag}</Tag> : null}
        </span>
      ) : null}
    </>
  );
  const tone = cn(
    band.status === "current" ? "border-brand bg-brand-soft" : "bg-card",
    band.status !== "current" && (fork ? "border-violet" : "border-border-muted"),
  );
  const common = {
    "data-testid": "track-band",
    "data-band": band.band,
    "data-status": band.status,
    "aria-current": band.status === "current" ? ("step" as const) : undefined,
  };
  if (!expandable) {
    return (
      <article {...common} className={cn(CARD, tone)}>
        {head}
      </article>
    );
  }
  // The level in progress is open on its modules; the others open on a touch (a band ahead is read-only).
  return (
    <details {...common} open={band.status === "current"} className={cn("group rounded-xl border", tone)}>
      <summary className={cn(SUMMARY, "min-h-[88px] px-5 py-3 max-lg:px-4 max-sm:flex-wrap max-sm:gap-y-1.5")}>
        {head}
        <Icon
          name="chevron-down"
          aria-hidden
          className="flex-none text-muted-foreground transition-transform group-open:rotate-180"
        />
      </summary>
      <ol
        aria-label={labels.modulesLabel}
        className="m-0 flex list-none flex-col gap-2 border-t border-border-muted px-5 py-3 max-lg:px-4"
      >
        {band.modules.map((module) => (
          <ModuleRow key={module.id} module={module} today={labels.todayTag} />
        ))}
        {band.exam ? <ExamRow exam={band.exam} /> : null}
      </ol>
    </details>
  );
}

function ModuleCard({ module }: { module: TrackModule }) {
  const closed = module.status === "locked" || module.status === "preparing";
  const body = (
    <>
      <span
        className={cn(
          "w-[26px] flex-none font-mono text-caption font-bold",
          closed ? "text-muted-foreground" : "text-violet",
        )}
      >
        {module.code}
      </span>
      <div className="min-w-0 flex-1">
        <h3
          className={cn(
            "m-0 text-[16px] leading-[1.3] font-bold",
            closed ? "text-muted-foreground" : "text-foreground",
          )}
        >
          {module.title}
        </h3>
        <p className="m-0 mt-0.5 text-[13px] leading-[1.4] text-muted-foreground">{module.summary}</p>
      </div>
      {module.state || module.optional ? (
        <span className={TAGS}>
          {module.state ? (
            <Tag tone={module.status === "done" ? "success" : module.status === "preparing" ? "muted" : "violet"}>
              {module.state}
            </Tag>
          ) : null}
          {module.optional ? <Tag tone="muted">{module.optional}</Tag> : null}
        </span>
      ) : null}
    </>
  );
  const label = [`${module.code} ${module.title}`, module.spoken, module.optional].filter(Boolean).join(", ");
  const className = cn(
    CARD,
    closed ? "border-dashed bg-card" : "border-violet/40 bg-card",
    module.status === "preparing" && "border-violet/40",
    module.status === "locked" && "border-halo",
    module.status === "current" && "border-violet bg-violet-soft",
  );
  if (module.href) {
    return (
      <Link
        href={module.href}
        aria-label={label}
        data-testid="track-module"
        data-module={module.id}
        data-status={module.status}
        aria-current={module.status === "current" ? "step" : undefined}
        className={cn(
          className,
          "text-inherit no-underline transition-colors hover:border-violet focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--ring)",
        )}
      >
        {body}
      </Link>
    );
  }
  return (
    <article
      aria-label={label}
      data-testid="track-module"
      data-module={module.id}
      data-status={module.status}
      className={className}
    >
      {body}
    </article>
  );
}

function ExamCard({ exam, code, open }: { exam: TrackExam; code: string; open: boolean }) {
  const body = (
    <>
      <span className="w-[26px] flex-none font-mono text-caption font-bold text-muted-foreground">{code}</span>
      <div className="min-w-0 flex-1">
        <h3
          className={cn("m-0 text-[16px] leading-[1.3] font-bold", open ? "text-foreground" : "text-muted-foreground")}
        >
          {exam.title}
        </h3>
        <p className="m-0 mt-0.5 text-[13px] leading-[1.4] text-muted-foreground">{exam.summary}</p>
      </div>
      <span className={TAGS}>
        <Tag tone="muted">{exam.tag}</Tag>
      </span>
    </>
  );
  const label = `${exam.title}, ${exam.tag}`;
  if (exam.href) {
    return (
      <Link
        href={exam.href}
        aria-label={label}
        data-testid="track-exam"
        data-open="true"
        className={cn(
          CARD,
          "border-dashed border-violet bg-card no-underline hover:bg-violet-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        )}
      >
        {body}
      </Link>
    );
  }
  return (
    <article aria-label={label} data-testid="track-exam" className={cn(CARD, "border-dashed border-halo bg-card")}>
      {body}
    </article>
  );
}

function AiHead({ labels, open }: { labels: TrackMapLabels; open: boolean }) {
  return (
    <div
      data-testid="track-ai"
      data-state={open ? "open" : "closed"}
      className={cn(
        "flex flex-col gap-1 rounded-xl border px-[18px] py-3.5",
        open ? "border-violet bg-violet-soft" : "border-dashed border-violet bg-card",
      )}
    >
      <p className="m-0 font-mono text-[11px] font-medium tracking-[0.1em] text-violet uppercase">{labels.aiEyebrow}</p>
      <div className="flex items-center gap-3">
        <h2 className="m-0 flex-1 text-[24px] leading-[1.2] font-bold tracking-[-0.02em] max-lg:text-[20px]">
          {labels.aiTitle}
        </h2>
        <Tag tone={open ? "violet" : "muted"}>{labels.aiState}</Tag>
      </div>
      <p className="m-0 text-[13px] text-muted-foreground">{labels.aiMeta}</p>
    </div>
  );
}

type Row = { key: string; left?: ReactNode; rail: Parameters<typeof TrackRail>[0]; right?: ReactNode };

/**
 * Percorso's map (boards N1, N2): the Python line P1–P5 and the "Python for AI" branch leaving P3, with A1–A5 and the
 * AI exam. Closed, the branch is dashed with its nodes locked and says what is missing; open, it is solid and every
 * module says where it stands. On a computer the two tracks run side by side; on a phone they are interleaved in one
 * column, as on the home page. Every node's state is in words (a tag, and the accessible name), never in colour alone.
 */
export function TrackMap({ open, bands, modules, exam, labels }: Props) {
  const line: TrackLine = open ? "branch" : "branch-closed";
  const forkIndex = bands.findIndex((band) => band.band === FORK);
  const mainLane = (index: number): TrackLane => [
    index > 0 ? segment(bands[index]) : null,
    index < bands.length - 1 ? segment(bands[index + 1]) : null,
  ];
  const examNode: TrackNodeKind = open ? "exam" : "locked";

  // The computer: one row per band, the branch's cards on the right from the fork's row on (N1, N2 desktop).
  const wide: Row[] = [];
  const branchCards: { node: TrackNodeKind; card: ReactNode; last: boolean }[] = [
    ...modules.map((module) => ({
      node: moduleNode(module),
      card: <ModuleCard module={module} />,
      last: false,
    })),
    { node: examNode, card: <ExamCard exam={exam} code={labels.examCode} open={open} />, last: true },
  ];
  const rows = Math.max(bands.length, forkIndex + 1 + branchCards.length);
  for (let index = 0; index < rows; index++) {
    const band = bands[index];
    const branchIndex = index - forkIndex - 1;
    const branchCard = branchIndex >= 0 ? branchCards[branchIndex] : undefined;
    wide.push({
      key: band?.band ?? `ai-${branchIndex}`,
      left: band ? <BandCard band={band} forkTag={labels.forkTag} labels={labels} /> : undefined,
      rail: {
        size: "lg",
        main: band ? mainLane(index) : [null, null],
        mainNode: band ? bandNode(band) : undefined,
        fork: index === forkIndex ? (open ? "open" : "closed") : undefined,
        branch: branchCard ? [line, branchCard.last ? null : line] : [null, null],
        branchNode: branchCard?.node,
      },
      right: index === forkIndex ? <AiHead labels={labels} open={open} /> : branchCard?.card,
    });
  }

  // The phone: one column, the two tracks interleaved as they run side by side (N1, N2 phone).
  const narrow: Row[] = [];
  const pythonAfterFork = bands.slice(forkIndex + 1);
  bands.slice(0, forkIndex + 1).forEach((band, index) => {
    narrow.push({
      key: band.band,
      left: <BandCard band={band} forkTag={labels.forkTag} labels={labels} />,
      rail: {
        size: "sm",
        main: mainLane(index),
        mainNode: bandNode(band),
        fork: index === forkIndex ? (open ? "open" : "closed") : undefined,
      },
    });
  });
  const through = (index: number): TrackLane => {
    const seg = segment(bands[index]);
    return [seg, seg];
  };
  narrow.push({
    key: "ai",
    left: <AiHead labels={labels} open={open} />,
    rail: {
      size: "sm",
      main: pythonAfterFork.length > 0 ? through(forkIndex + 1) : [null, null],
      branch: [line, line],
    },
  });
  branchCards.forEach((entry, branchIndex) => {
    const bandIndex = forkIndex + 1 + branchIndex;
    const band = bands[bandIndex];
    if (band) {
      narrow.push({
        key: band.band,
        left: <BandCard band={band} forkTag={labels.forkTag} labels={labels} />,
        rail: { size: "sm", main: mainLane(bandIndex), mainNode: bandNode(band), branch: [line, line] },
      });
    }
    const nextBand = bandIndex + 1 < bands.length;
    narrow.push({
      key: `ai-${branchIndex}`,
      left: entry.card,
      rail: {
        size: "sm",
        main: nextBand ? through(bandIndex + 1) : [null, null],
        branch: [line, entry.last ? null : line],
        branchNode: entry.node,
      },
    });
  });
  // Bands left after the branch's last card (never with five modules, kept for a shorter branch).
  for (let bandIndex = forkIndex + 1 + branchCards.length; bandIndex < bands.length; bandIndex++) {
    const band = bands[bandIndex] as TrackBand;
    narrow.push({
      key: band.band,
      left: <BandCard band={band} forkTag={labels.forkTag} labels={labels} />,
      rail: { size: "sm", main: mainLane(bandIndex), mainNode: bandNode(band) },
    });
  }

  const how = (
    <div className="flex flex-col gap-2.5 rounded-xl border border-border-muted bg-card px-6 py-5">
      <p className="m-0 font-mono text-[11px] font-medium tracking-[0.1em] text-muted-foreground uppercase">
        {labels.howEyebrow}
      </p>
      <p className="m-0 text-[15px] leading-[1.55] text-muted-foreground">{labels.how}</p>
      {labels.toOpen ? (
        <p className="m-0 text-sm text-foreground" data-testid="track-to-open">
          {labels.toOpen}
        </p>
      ) : null}
    </div>
  );

  return (
    <section aria-label={labels.list} data-testid="track-map" data-state={open ? "open" : "closed"}>
      <div className="max-lg:hidden" data-testid="track-map-wide">
        <div className="mb-2 grid grid-cols-[minmax(0,1fr)_144px_minmax(0,1fr)]">
          <div className="flex flex-col gap-1.5">
            <p className="m-0 font-mono text-[11px] font-medium tracking-[0.1em] text-muted-foreground uppercase">
              {labels.mainEyebrow}
            </p>
            <div className="flex items-baseline gap-3">
              <h2 className="m-0 text-[24px] font-bold tracking-[-0.02em]">{labels.mainTitle}</h2>
              <span className="text-sm text-muted-foreground">{labels.mainScale}</span>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_144px_minmax(0,1fr)]">
          {wide.map((row, index) => (
            <div key={row.key} className="contents">
              <div className="py-2" style={{ gridRow: index + 1, gridColumn: 1 }}>
                {row.left}
              </div>
              <div className="flex" style={{ gridRow: index + 1, gridColumn: 2 }}>
                <TrackRail {...row.rail} />
              </div>
              {index === 0 ? (
                <div className="relative z-[2] py-2" style={{ gridRow: "1 / span 2", gridColumn: 3 }}>
                  {how}
                </div>
              ) : index === 1 ? null : (
                <div className="py-2" style={{ gridRow: index + 1, gridColumn: 3 }}>
                  {row.right}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="lg:hidden" data-testid="track-map-narrow">
        <h2 className="sr-only">{labels.mainTitle}</h2>
        <div className="mb-3 flex flex-col gap-2 rounded-xl border border-border-muted bg-card px-4 py-3.5">
          <p className="m-0 text-sm leading-[1.5] text-muted-foreground">{labels.short}</p>
          {labels.toOpen ? <p className="m-0 text-sm text-foreground">{labels.toOpen}</p> : null}
        </div>
        <div aria-hidden className="mb-1 flex font-mono text-[11px] font-bold">
          <span className="w-7 text-center text-link">PY</span>
          <span className="w-10 text-center text-violet">AI</span>
        </div>
        {narrow.map((row) => (
          <div key={row.key} className="flex">
            <TrackRail {...row.rail} />
            <div className="min-w-0 flex-1 py-1.5">{row.left}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
