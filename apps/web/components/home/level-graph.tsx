import { getTranslations } from "next-intl/server";
import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Reveal } from "./reveal";

type Level = "P1" | "P2" | "P3" | "P4" | "P5";
type Module = "A1" | "A2" | "A3" | "A4" | "A5" | "E";
type NodeKind = "main" | "fork" | "branch" | "exam";

const LEVELS: Level[] = ["P1", "P2", "P3", "P4", "P5"];
const MODULES: Module[] = ["A1", "A2", "A3", "A4", "A5", "E"];
/** The horizontal graph's nine columns: P1–P5 on the main line, A1–E on the branch from the fourth on. */
const GRID = "grid grid-cols-9";

/**
 * One row's slice of the graph (the vertical graph, like N2 phone): the main line (cyan) and the AI branch (violet) in two lanes, each drawn
 * as a top half and a bottom half so the lines join across rows of any height, a node on either lane, and at P3 the
 * elbow where the branch leaves the main line. `row` staggers the entrance (H2 · B).
 */
function Rail(props: {
  row: number;
  main?: [top: boolean, bottom: boolean];
  branch?: [top: boolean, bottom: boolean];
  node?: NodeKind;
  branchNode?: NodeKind;
  fork?: boolean;
}) {
  const { row, main = [false, false], branch = [false, false], node, branchNode, fork } = props;
  const lanes = { main: 14, branch: 48, width: 64 };
  const style = {
    "--row": row,
    "--lane-main": `${lanes.main}px`,
    "--lane-branch": `${lanes.branch}px`,
  } as CSSProperties;
  return (
    <div
      aria-hidden="true"
      className="home-rail-cell relative flex-none self-stretch"
      style={{ ...style, width: lanes.width }}
    >
      {main[0] && <span className="home-line home-line-top left-(--lane-main) bg-brand" />}
      {main[1] && <span className="home-line home-line-bottom left-(--lane-main) bg-brand" />}
      {branch[0] && <span className="home-line home-line-top home-branch left-(--lane-branch) bg-[#8e51ff]" />}
      {branch[1] && <span className="home-line home-line-bottom home-branch left-(--lane-branch) bg-[#8e51ff]" />}
      {fork && <span className="home-fork home-branch" />}
      {node && <GraphNode kind={node} lane="main" />}
      {branchNode && <GraphNode kind={branchNode} lane="branch" />}
    </div>
  );
}

/**
 * One column's slice of a horizontal lane (H1 desktop): the line's left and right halves, so the line joins across
 * columns, its node, at P3 the drop out of the node, and on the branch's lane the elbow that turns the drop to the
 * right. `col` staggers the entrance from left to right (H2 · B).
 */
function Lane(props: {
  col: number;
  tone: "main" | "branch";
  left?: boolean;
  right?: boolean;
  down?: boolean;
  elbow?: boolean;
  node?: NodeKind;
}) {
  const { col, tone, left, right, down, elbow, node } = props;
  const color = tone === "main" ? "bg-brand" : "bg-[#8e51ff]";
  // The branch is drawn after the main line has passed P3.
  const row = tone === "main" ? col : col + 2;
  return (
    <div
      className="home-lane relative"
      style={{ gridColumn: col + 1, "--row": row, "--lane-main": "50%", "--lane-branch": "50%" } as CSSProperties}
    >
      {left && <span className={cn("home-hline home-hline-left", color, tone === "branch" && "home-branch")} />}
      {right && <span className={cn("home-hline home-hline-right", color, tone === "branch" && "home-branch")} />}
      {down && <span className="home-line home-line-bottom home-branch left-1/2 bg-[#8e51ff]" />}
      {elbow && <span className="home-elbow home-branch" />}
      {node && <GraphNode kind={node} lane={tone === "main" ? "main" : "branch"} />}
    </div>
  );
}

function GraphNode({ kind, lane }: { kind: NodeKind; lane: "main" | "branch" }) {
  return (
    <span
      className={cn(
        "home-node absolute top-[calc(50%-14px)] z-[1] grid size-7 place-items-center rounded-full bg-card",
        lane === "main" ? "left-[calc(var(--lane-main)-14px)]" : "left-[calc(var(--lane-branch)-14px)]",
        kind === "main" && "border-[3px] border-brand",
        kind === "fork" && "border-[3px] border-brand bg-brand shadow-[0_0_0_4px_var(--violet-soft)]",
        kind === "branch" && "border-[3px] border-[#8e51ff]",
        kind === "exam" && "border-2 border-dashed border-[#8e51ff] text-violet",
      )}
    >
      {kind === "exam" && (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="size-3"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M6 21V4h11l-2 4 2 4H6" />
        </svg>
      )}
    </span>
  );
}

function Tag({ children, tone = "plain" }: { children: ReactNode; tone?: "plain" | "violet" }) {
  return (
    <span
      className={cn(
        "flex-none self-start rounded-sm px-2 py-0.5 font-mono text-[12px] font-medium sm:self-center",
        tone === "violet" ? "bg-violet-soft text-violet" : "bg-page text-muted-foreground",
      )}
    >
      {children}
    </span>
  );
}

/**
 * The levels as a GitHub-style graph: on a wide screen it runs left to right (the Python line on top, the AI branch
 * leaving P3 and running below it); on a phone or tablet it runs top to bottom, the two tracks interleaved (N2 phone).
 */
export async function LevelGraph() {
  const t = await getTranslations("Landing.levels");

  const levelCard = (level: Level, row: number, phone: boolean) => {
    const fork = level === "P3";
    return (
      <article
        className={cn(
          "home-card flex gap-3 rounded-xl border bg-card sm:items-center sm:gap-3.5",
          phone ? "flex-row px-4 py-3.5" : "h-[88px] px-5",
          fork ? "border-[#8e51ff]" : "border-border-muted",
        )}
        style={{ "--row": row } as CSSProperties}
      >
        <span className="mt-0.5 w-[26px] flex-none font-mono text-[12px] font-bold text-link sm:mt-0">{level}</span>
        <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3.5">
          <div className="min-w-0 flex-1">
            <h3 className="m-0 text-[16px] leading-[1.3] font-bold text-foreground sm:text-[17px]">
              {t(`p.${level}.name`)}
            </h3>
            <p className="m-0 mt-0.5 text-[13px] leading-[1.4] text-muted-foreground">{t(`p.${level}.topics`)}</p>
          </div>
          {fork ? (
            <Tag tone="violet">{phone ? t("forkLong") : t("fork")}</Tag>
          ) : (
            <Tag>{t("band", { range: t(`p.${level}.range`) })}</Tag>
          )}
        </div>
      </article>
    );
  };

  const moduleCard = (module: Module, row: number, phone: boolean) => {
    const exam = module === "E";
    return (
      <article
        className={cn(
          "home-card flex gap-3 rounded-xl border sm:items-center sm:gap-3.5",
          phone ? "px-4 py-3.5" : "h-[88px] px-5",
          exam ? "border-dashed border-[#c4b4ff] bg-violet-soft" : "border-[#ddd6ff] bg-card dark:border-[#4d179a]",
        )}
        style={{ "--row": row } as CSSProperties}
      >
        <span className="mt-0.5 w-[26px] flex-none font-mono text-[12px] font-bold text-violet sm:mt-0">{module}</span>
        <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3.5">
          <div className="min-w-0 flex-1">
            <h3 className="m-0 text-[16px] leading-[1.3] font-bold text-foreground sm:text-[17px]">
              {t(`a.${module}.name`)}
            </h3>
            <p className="m-0 mt-0.5 text-[13px] leading-[1.4] text-muted-foreground">{t(`a.${module}.desc`)}</p>
          </div>
          {module === "A5" && <Tag>{t("optional")}</Tag>}
        </div>
      </article>
    );
  };

  const aiHead = (row: number, phone: boolean) => (
    <div
      className={cn(
        "home-card flex flex-col justify-center gap-1 rounded-xl border border-[#8e51ff] bg-violet-soft",
        phone ? "p-4" : "min-h-[88px] px-5 py-3",
      )}
      style={{ "--row": row } as CSSProperties}
    >
      <div className="font-mono text-[11px] font-medium tracking-[0.1em] text-violet uppercase">{t("aiEyebrow")}</div>
      <h3 className="m-0 text-[22px] leading-[1.2] font-bold tracking-[-0.02em] text-foreground sm:text-[24px]">
        {t("aiTitle")}
      </h3>
      <p className="m-0 text-[13px] text-muted-foreground">{t("aiMeta")}</p>
    </div>
  );

  // The horizontal graph's tiles: one column each, the code and tag on top, then the name and what it covers.
  const levelTile = (level: Level, col: number) => {
    const fork = level === "P3";
    return (
      <article
        className={cn(
          "home-card flex h-full flex-col gap-1.5 rounded-xl border bg-card p-3.5",
          fork ? "border-[#8e51ff]" : "border-border-muted",
        )}
        style={{ "--row": col } as CSSProperties}
      >
        <div className="flex items-center justify-between gap-1.5">
          <span className="font-mono text-[12px] font-bold text-link">{level}</span>
          <span
            className={cn(
              "rounded-sm px-1.5 py-0.5 font-mono text-[11px] font-medium",
              fork ? "bg-violet-soft text-violet" : "bg-page text-muted-foreground",
            )}
          >
            {fork ? t("fork") : t(`p.${level}.range`)}
          </span>
        </div>
        <h3 className="m-0 text-[16px] leading-[1.25] font-bold text-foreground">{t(`p.${level}.name`)}</h3>
        <p className="m-0 text-[12.5px] leading-[1.4] text-muted-foreground">{t(`p.${level}.topics`)}</p>
      </article>
    );
  };

  const moduleTile = (module: Module, col: number) => {
    const exam = module === "E";
    return (
      <article
        className={cn(
          "home-card flex h-full flex-col gap-1.5 rounded-xl border p-3.5",
          exam ? "border-dashed border-[#c4b4ff] bg-violet-soft" : "border-[#ddd6ff] bg-card dark:border-[#4d179a]",
        )}
        style={{ "--row": col } as CSSProperties}
      >
        <span className="font-mono text-[12px] font-bold text-violet">{module}</span>
        <h3 className="m-0 text-[15px] leading-[1.25] font-bold text-foreground">{t(`a.${module}.name`)}</h3>
        <p className="m-0 text-[12.5px] leading-[1.4] text-muted-foreground">{t(`a.${module}.desc`)}</p>
        {module === "A5" && (
          <span className="self-start rounded-sm bg-page px-1.5 py-0.5 font-mono text-[11px] font-medium text-muted-foreground">
            {t("optional")}
          </span>
        )}
      </article>
    );
  };

  const explain = (
    <div
      className="home-card flex h-full flex-col gap-2.5 rounded-xl border border-border-muted bg-card px-6 py-5"
      style={{ "--row": 0 } as CSSProperties}
    >
      <div className="font-mono text-[11px] font-medium tracking-[0.1em] text-muted-foreground uppercase">
        {t("explainEyebrow")}
      </div>
      <p className="m-0 text-[15px] leading-[1.55] text-muted-foreground">
        {t.rich("explain", {
          main: (chunks) => <b className="text-link">{chunks}</b>,
          ai: (chunks) => <b className="text-violet">{chunks}</b>,
        })}
      </p>
      <div aria-hidden="true" className="mt-auto flex gap-4 font-mono text-[11px] font-bold uppercase">
        <span className="flex items-center gap-1.5 text-link">
          <span className="h-[3px] w-[18px] bg-brand" />
          {t("legendMain")}
        </span>
        <span className="flex items-center gap-1.5 text-violet">
          <span className="h-[3px] w-[18px] bg-[#8e51ff]" />
          {t("legendAi")}
        </span>
      </div>
    </div>
  );

  const start = (
    <div
      className="home-card flex h-full flex-col gap-2 rounded-xl border border-dashed border-border px-6 py-5"
      style={{ "--row": 3 } as CSSProperties}
    >
      <div className="font-mono text-[11px] font-medium tracking-[0.1em] text-muted-foreground uppercase">
        {t("startEyebrow")}
      </div>
      <h3 className="m-0 text-[18px] leading-[1.3] font-bold text-foreground">{t("startTitle")}</h3>
      <p className="m-0 text-[14px] leading-[1.55] text-muted-foreground">{t("start")}</p>
    </div>
  );

  // The phone's single column: the two tracks interleaved as they run side by side (N2 phone).
  const phoneRows: { card: ReactNode; rail: Parameters<typeof Rail>[0] }[] = [
    { card: levelCard("P1", 0, true), rail: { row: 0, main: [false, true], node: "main" } },
    { card: levelCard("P2", 1, true), rail: { row: 1, main: [true, true], node: "main" } },
    { card: levelCard("P3", 2, true), rail: { row: 2, main: [true, true], node: "fork", fork: true } },
    { card: aiHead(3, true), rail: { row: 3, main: [true, true], branch: [true, true] } },
    { card: levelCard("P4", 4, true), rail: { row: 4, main: [true, true], branch: [true, true], node: "main" } },
    {
      card: moduleCard("A1", 5, true),
      rail: { row: 5, main: [true, true], branch: [true, true], branchNode: "branch" },
    },
    { card: levelCard("P5", 6, true), rail: { row: 6, main: [true, false], branch: [true, true], node: "main" } },
    { card: moduleCard("A2", 7, true), rail: { row: 7, branch: [true, true], branchNode: "branch" } },
    { card: moduleCard("A3", 8, true), rail: { row: 8, branch: [true, true], branchNode: "branch" } },
    { card: moduleCard("A4", 9, true), rail: { row: 9, branch: [true, true], branchNode: "branch" } },
    { card: moduleCard("A5", 10, true), rail: { row: 10, branch: [true, true], branchNode: "branch" } },
    { card: moduleCard("E", 11, true), rail: { row: 11, branch: [true, false], branchNode: "exam" } },
  ];

  return (
    <section id="livelli" className="scroll-mt-4">
      <Reveal className="home-reveal mx-auto flex w-full max-w-[75rem] flex-col gap-6 px-5 pt-14 pb-10 sm:px-8 lg:gap-7 lg:pt-24 lg:pb-[88px]">
        <div className="flex max-w-[45rem] flex-col gap-2.5 lg:gap-3">
          <div className="font-mono text-[12px] font-medium tracking-[0.1em] text-muted-foreground uppercase">
            {t("eyebrow")}
          </div>
          <h2 className="m-0 text-[30px] leading-[1.15] font-bold tracking-[-0.02em] text-foreground lg:text-[44px]">
            {t("title")}
          </h2>
          <p className="m-0 text-[16px] leading-[1.55] text-muted-foreground lg:text-[18px] lg:leading-[1.6]">
            {t("lead")}
          </p>
        </div>

        <div className="hidden xl:block">
          <div className="mb-2.5 flex items-baseline gap-2.5 px-1">
            <span className="font-mono text-[11px] font-medium tracking-[0.1em] text-link uppercase">
              {t("mainEyebrow")}
            </span>
            <span className="text-[13px] text-muted-foreground">{t("mainScale")}</span>
          </div>
          <div className={GRID}>
            {LEVELS.map((level, col) => (
              <div key={level} className="px-1" style={{ gridColumn: col + 1 }}>
                {levelTile(level, col)}
              </div>
            ))}
            <div className="px-1" style={{ gridColumn: "6 / span 4" }}>
              {explain}
            </div>
          </div>
          <div aria-hidden="true" className={cn(GRID, "h-14")}>
            {LEVELS.map((level, col) => (
              <Lane
                key={level}
                col={col}
                tone="main"
                left={col > 0}
                right={col < LEVELS.length - 1}
                down={col === 2}
                node={col === 2 ? "fork" : "main"}
              />
            ))}
          </div>
          <div aria-hidden="true" className={cn(GRID, "h-14")}>
            <Lane col={2} tone="branch" elbow />
            {MODULES.map((module, i) => (
              <Lane
                key={module}
                col={i + 3}
                tone="branch"
                left
                right={i < MODULES.length - 1}
                node={module === "E" ? "exam" : "branch"}
              />
            ))}
          </div>
          <div className={cn(GRID, "mt-1")}>
            <div className="px-1" style={{ gridColumn: "1 / span 3" }}>
              {start}
            </div>
            {MODULES.map((module, i) => (
              <div key={module} className="px-1" style={{ gridColumn: i + 4 }}>
                {moduleTile(module, i + 3)}
              </div>
            ))}
          </div>
          <div className={cn(GRID, "mt-3")}>
            <div className="flex items-baseline gap-2.5 px-1" style={{ gridColumn: "4 / span 6" }}>
              <h3 className="m-0 text-[16px] font-bold text-violet">{t("aiTitle")}</h3>
              <span className="text-[13px] text-muted-foreground">{t("aiMeta")}</span>
            </div>
          </div>
        </div>

        <div className="mx-auto w-full max-w-2xl xl:hidden">
          <div aria-hidden="true" className="mb-2 flex font-mono text-[11px] font-bold">
            <span className="w-7 text-center text-link">{t("laneMain")}</span>
            <span className="w-10 text-center text-violet">{t("laneAi")}</span>
          </div>
          {phoneRows.map((r) => (
            <div key={r.rail.row} className="flex">
              <Rail {...r.rail} />
              <div className="min-w-0 flex-1 py-1.5">{r.card}</div>
            </div>
          ))}
        </div>
      </Reveal>
    </section>
  );
}
