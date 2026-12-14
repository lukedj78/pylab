// One coverage number for the whole repo: the unit tests' (coverage/coverage-final.json, `pnpm test:coverage`) and the
// end-to-end tests' (apps/web/coverage/e2e/coverage-report.json, `pnpm --filter @pylab/web e2e:coverage`) together.
// A line counts as covered when either run executed it. The e2e report lists every line of code with its count; the
// unit report is by statement, so a line is run in a unit test when the innermost statement around it ran. The lines
// measured are the ones a statement starts on (as vitest counts them), for both runs: an e2e line outside them is ignored. Prints the lines covered per area and for the total, and fails
// when the total is under the floor (`--min 80`, the default) or when the e2e tests alone are under theirs (`--min-e2e`, off by default). Same files as vitest.config.ts measures.
//   node scripts/coverage-merge.mjs [--min 80] [--min-e2e 60] [--json coverage/merged-summary.json]
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const option = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const min = Number(option("--min", "80"));
const minE2e = Number(option("--min-e2e", "0"));
const summaryFile = option("--json", "");

const inputs = [
  { name: "unit", file: resolve(repo, "coverage/coverage-final.json") },
  { name: "e2e", file: resolve(repo, "apps/web/coverage/e2e/coverage-report.json") },
];

/** The files vitest.config.ts measures. */
const measured = (path) =>
  /^(apps\/web\/(agent|app|lib|i18n)\/|packages\/[^/]+\/src\/)/.test(path) &&
  /\.tsx?$/.test(path) &&
  !/\.(test|e2e)\.tsx?$/.test(path) &&
  !/\.d\.ts$/.test(path) &&
  // The developer pages (showcase, email previews) exist only in `next dev`: every build answers 404 there.
  !path.startsWith("apps/web/app/[locale]/dev/");

/** area of a file: `packages/services` or `apps/web/lib`. */
const area = (path) =>
  path.startsWith("packages/") ? path.split("/").slice(0, 2).join("/") : path.split("/").slice(0, 3).join("/");

/** The statements of one file in one run, as line spans. */
function spansOf(entry) {
  return Object.entries(entry.statementMap).map(([id, location]) => ({
    from: location.start.line,
    to: location.end?.line ?? location.start.line,
    hit: entry.s[id] > 0,
  }));
}

/**
 * Whether a run executed this line: the innermost statement around it ran. A statement spans the ones nested in it, so
 * a function that ran does not hide the branch inside it that did not; and a run whose statements are coarser than the
 * other's (the e2e's against the unit tests') can still tell a line inside one of its statements was run.
 */
function ran(spans, line) {
  let inner;
  for (const span of spans) {
    if (span.from > line || span.to < line) continue;
    if (!inner || span.to - span.from < inner.to - inner.from) inner = span;
  }
  return inner?.hit === true;
}

/** path -> { lines: the lines measured, unit: the unit run's spans, e2e: lines the e2e run executed }. */
const files = new Map();
const entryOf = (path) => {
  const known = files.get(path);
  if (known) return known;
  const entry = { lines: new Set(), unit: [], e2e: new Set() };
  files.set(path, entry);
  return entry;
};
const repoPath = (key) => (key.startsWith("/") ? relative(repo, key) : key).replaceAll("\\", "/");

for (const { name, file } of inputs) {
  if (!existsSync(file)) {
    console.error(`${name}: ${relative(repo, file)} not found, skipped`);
    continue;
  }
  const data = JSON.parse(readFileSync(file, "utf8"));
  let used = 0;
  if (name === "unit") {
    for (const [key, statements] of Object.entries(data)) {
      const path = repoPath(key);
      if (!measured(path)) continue;
      used += 1;
      const entry = entryOf(path);
      const spans = spansOf(statements);
      for (const span of spans) entry.lines.add(span.from);
      entry.unit.push(spans);
    }
  } else {
    for (const report of data.files) {
      const path = repoPath(report.sourcePath ?? "");
      if (!measured(path)) continue;
      used += 1;
      const entry = entryOf(path);
      for (const [line, count] of Object.entries(report.data.lines)) {
        // A number is the times the line ran; "1/2" is a line that ran in part.
        if (typeof count === "string" || count > 0) entry.e2e.add(Number(line));
      }
    }
  }
  console.error(`${name}: ${used} files`);
}

const areas = new Map();
let total = 0;
let covered = 0;
let coveredByUnit = 0;
let coveredByE2e = 0;
for (const [path, { lines, unit, e2e }] of files) {
  const entry = areas.get(area(path)) ?? { total: 0, covered: 0 };
  for (const line of lines) {
    entry.total += 1;
    total += 1;
    const byUnit = unit.some((spans) => ran(spans, line));
    if (byUnit) coveredByUnit += 1;
    if (e2e.has(line)) coveredByE2e += 1;
    if (byUnit || e2e.has(line)) {
      entry.covered += 1;
      covered += 1;
    }
  }
  areas.set(area(path), entry);
}

const pct = (a, b) => (b === 0 ? 100 : (a / b) * 100);
const rows = [...areas].sort(([a], [b]) => a.localeCompare(b));
for (const [name, { total: t, covered: c }] of rows)
  console.log(`${name.padEnd(34)} ${pct(c, t).toFixed(1).padStart(5)}%  ${c}/${t}`);
const totalPct = pct(covered, total);
console.log(`${"TOTAL (unit + e2e)".padEnd(34)} ${totalPct.toFixed(1).padStart(5)}%  ${covered}/${total}`);
console.log(
  `  of which the unit tests alone    ${pct(coveredByUnit, total).toFixed(1).padStart(5)}%  ${coveredByUnit}/${total}`,
);
console.log(
  `  of which the e2e tests alone     ${pct(coveredByE2e, total).toFixed(1).padStart(5)}%  ${coveredByE2e}/${total}`,
);

// biome-ignore lint/suspicious/noUndeclaredEnvVars: set by GitHub Actions on the runner, not a turbo task input
const stepSummary = process.env.GITHUB_STEP_SUMMARY;
if (stepSummary) {
  appendFileSync(
    stepSummary,
    [
      "## Coverage, unit and end-to-end tests together",
      "",
      "| Area | Lines covered | Lines |",
      "| --- | ---: | ---: |",
      ...rows.map(([name, { total: t, covered: c }]) => `| ${name} | ${pct(c, t).toFixed(1)}% | ${c}/${t} |`),
      `| **total** | **${totalPct.toFixed(1)}%** (floor ${min}%) | ${covered}/${total} |`,
      `| unit tests alone | ${pct(coveredByUnit, total).toFixed(1)}% | ${coveredByUnit}/${total} |`,
      `| e2e tests alone | ${pct(coveredByE2e, total).toFixed(1)}%${minE2e ? ` (floor ${minE2e}%)` : ""} | ${coveredByE2e}/${total} |`,
      "",
    ].join("\n"),
  );
}

if (summaryFile) {
  mkdirSync(dirname(resolve(repo, summaryFile)), { recursive: true });
  writeFileSync(
    resolve(repo, summaryFile),
    `${JSON.stringify({ lines: { total, covered, pct: Number(totalPct.toFixed(2)), unit: coveredByUnit, e2e: coveredByE2e }, areas: Object.fromEntries(rows) }, null, 2)}\n`,
  );
}

const e2ePct = pct(coveredByE2e, total);
if (e2ePct < minE2e) {
  console.error(`E2e line coverage ${e2ePct.toFixed(1)}% is under the ${minE2e}% floor.`);
  process.exitCode = 1;
}
if (totalPct < min) {
  console.error(`Line coverage ${totalPct.toFixed(1)}% is under the ${min}% floor.`);
  process.exit(1);
}
