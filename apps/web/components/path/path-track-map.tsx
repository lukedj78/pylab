import { type Band, bandSchema, type LearningPath, pathBands } from "@pylab/contracts";
import { aiModuleSteps, pathMap as buildPathMap, isProject, type PathMap, pathForBand } from "@pylab/paths";
import type { AiTrackOverview, loadCurriculum } from "@pylab/services";
import { getFormatter, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { type ExamCardOpen, examSummary } from "./exam-card";
import { type TrackBand, type TrackBandModule, TrackMap, type TrackModule } from "./track-map";

const rank = (band: Band | null | undefined) => (band ? bandSchema.options.indexOf(band) : -1);

/**
 * The data of Percorso's two-track map (N1, N2): the Python bands from the learner's path and earned band, the AI
 * modules from the AI track's state (#13). Reads nothing itself: the page passes what it already loaded.
 */
export async function PathTrackMap({
  lang,
  path,
  earnedBand,
  pathMap,
  curriculum,
  ai,
  completed,
  examCard,
}: {
  lang: "en" | "it";
  path: LearningPath;
  earnedBand: Band | null;
  pathMap: PathMap;
  curriculum: Awaited<ReturnType<typeof loadCurriculum>>;
  ai: AiTrackOverview;
  completed: ReadonlySet<string>;
  examCard: ExamCardOpen | null;
}) {
  const format = await getFormatter();
  const t = await getTranslations("Path.track");
  const tPath = await getTranslations("Path");
  const tBands = await getTranslations("PlacementResult.bands");
  const tLevels = await getTranslations("Landing.levels");
  const from = pathBands(path).from;
  const earned = rank(earnedBand);
  const level = earnedBand && earned > rank(from) ? earnedBand : from;

  /** A band's modules for its card. The band in progress reads the learner's own map; a band behind is all done; a band ahead is read-only. */
  const modulesOf = (band: Band, status: "done" | "current" | "upcoming"): TrackBandModule[] => {
    const entries = band === from ? pathMap.modules : buildPathMap(curriculum, pathForBand(band), completed).modules;
    return entries.map((entry) => {
      const lessons = entry.steps.filter(({ step }) => !isProject(step));
      const lessonsDone = lessons.filter(({ status: s }) => s === "done").length;
      const moduleStatus = status === "done" ? "done" : status === "upcoming" ? "upcoming" : entry.status;
      const detail =
        moduleStatus === "done"
          ? tPath("moduleDone", { total: lessons.length })
          : moduleStatus === "current"
            ? tPath("moduleProgress", { done: lessonsDone, total: lessons.length })
            : tPath("moduleLessons", { count: lessons.length });
      return {
        id: entry.module.id,
        title: entry.module.title[lang],
        status: moduleStatus,
        detail,
        steps: entry.steps.map(({ step, status: stepStatus }) => {
          const s = status === "done" ? "done" : status === "upcoming" ? "upcoming" : stepStatus;
          return {
            id: step.id,
            title: step.title[lang],
            status: s,
            project: isProject(step),
            href: status === "upcoming" || s === "upcoming" ? null : `/app/lesson/${step.id}`,
            spoken: tPath(`stepStatus.${s}`),
          };
        }),
      };
    });
  };

  const bandExam = (): TrackBand["exam"] => {
    if (!examCard) return undefined;
    const { detail } = examSummary(examCard, tPath, format);
    const open = examCard.kind === "ready" || examCard.kind === "in_progress";
    return {
      title: tPath("exam", { band: examCard.band }),
      detail,
      state: examCard.kind === "passed" ? "passed" : open ? "open" : "locked",
      href: open ? "/app/exam" : null,
    };
  };

  const bands: TrackBand[] = bandSchema.options.map((band) => {
    const name = tBands(band);
    if (rank(band) < earned)
      return {
        band,
        name,
        status: "done",
        detail: t("bandPassed"),
        tag: t("bandDone"),
        modules: modulesOf(band, "done"),
      };
    if (band === from) {
      const done = pathMap.modules.filter((entry) => entry.status === "done").length;
      const current = pathMap.modules.find((entry) => entry.status !== "done");
      return {
        band,
        name,
        status: "current",
        detail: current
          ? t("bandNow", { done, total: pathMap.modules.length, module: current.module.title[lang] })
          : t("bandExam", { band }),
        tag: t("bandCurrent"),
        modules: modulesOf(band, "current"),
        exam: bandExam(),
      };
    }
    // The band earned by exam, when the path has not moved up to it yet (its lessons may not be out): the level now.
    if (rank(band) === earned && earned > rank(from))
      return {
        band,
        name,
        status: "current",
        detail: tPath(`topics.${band}`),
        tag: t("bandLevel"),
        modules: modulesOf(band, "current"),
      };
    if (rank(band) < rank(from))
      return {
        band,
        name,
        status: "done",
        detail: t("bandPlaced"),
        tag: t("bandDone"),
        modules: modulesOf(band, "done"),
      };
    return {
      band,
      name,
      status: "upcoming",
      detail: tPath(`topics.${band}`),
      tag: null,
      spoken: t("bandUpcoming"),
      modules: modulesOf(band, "upcoming"),
    };
  });

  const state = ai.state;
  const open = state.kind !== "closed";
  const map = state.kind === "closed" ? null : state.map;
  const modules: TrackModule[] = curriculum.aiModules.map((module, index) => {
    const base = {
      id: module.id,
      code: module.id.toUpperCase(),
      title: module.title[lang],
      summary: module.summary[lang],
      optional: module.optional ? t("optional") : null,
    };
    const entry = map?.modules[index];
    if (!entry) return { ...base, status: "locked", state: null, spoken: t("moduleLocked"), href: null };
    if (entry.status === "preparing") {
      const label = t("modulePreparing");
      return { ...base, status: "preparing", state: label, spoken: label, href: null };
    }
    if (entry.status === "done") {
      const first = aiModuleSteps(module)[0];
      const label = t("moduleDone");
      return { ...base, status: "done", state: label, spoken: label, href: first ? `/app/lesson/${first.id}` : null };
    }
    if (entry.status === "current") {
      const place = map?.current?.module.id === module.id ? map.current : null;
      const label = !place
        ? t("moduleWaiting")
        : place.position === 1 && entry.done === 0
          ? t("moduleStart")
          : t("moduleLesson", { position: place.position, of: place.of });
      // Said with its state: "A1 Working with data, in progress, lesson 2 of 6".
      const spoken =
        place && !(place.position === 1 && entry.done === 0)
          ? t("moduleCurrent", { position: place.position, of: place.of })
          : label;
      return {
        ...base,
        status: "current",
        state: label,
        spoken,
        href: place ? `/app/lesson/${place.step.id}` : null,
      };
    }
    return { ...base, status: "upcoming", state: null, spoken: t("moduleUpcoming"), href: null };
  });

  const required = curriculum.aiModules.filter((module) => !module.optional);
  const lastRequired = required[required.length - 1];
  const exam = {
    title: tLevels("a.E.name"),
    summary: tLevels("a.E.desc"),
    // Open after A4 (#20): a link to the exam's page; passed once the track is completed.
    tag:
      state.kind === "completed"
        ? t("examPassed")
        : map?.examOpen
          ? t("examOpen")
          : !lastRequired
            ? t("examSoon")
            : t("examAfter", { module: lastRequired.id.toUpperCase() }),
    href: state.kind === "completed" || map?.examOpen ? "/app/ai/exam" : null,
  };

  const rich = {
    b: (chunks: ReactNode) => <b className="text-foreground">{chunks}</b>,
    ai: (chunks: ReactNode) => <b className="text-violet">{chunks}</b>,
  };
  const missing = state.kind === "closed" ? state.missing : null;
  const toOpen = !missing
    ? null
    : missing.modules.done < missing.modules.total
      ? t.rich("toOpen", {
          done: missing.modules.done,
          total: missing.modules.total,
          count: (chunks) => <span className="font-mono text-caption text-muted-foreground">{chunks}</span>,
        })
      : t("toOpenExam");

  return (
    <TrackMap
      open={open}
      bands={bands}
      modules={modules}
      exam={exam}
      labels={{
        list: t("list"),
        mainEyebrow: t("mainEyebrow"),
        mainTitle: t("mainTitle"),
        mainScale: t("mainScale", { band: level }),
        aiEyebrow: t("aiEyebrow"),
        aiTitle: t("aiTitle"),
        aiMeta: t("aiMeta", { count: curriculum.aiModules.length }),
        aiState: open ? t("aiOpen") : t("aiClosed"),
        howEyebrow: t("howEyebrow"),
        how: t.rich(open ? "howOpen" : "howClosed", rich),
        short: t.rich(open ? "shortOpen" : "shortClosed", rich),
        toOpen,
        forkTag: t("fork"),
        examCode: t("examCode"),
        modulesLabel: tPath("modulesLabel"),
        todayTag: tPath("todayTag"),
      }}
    />
  );
}
