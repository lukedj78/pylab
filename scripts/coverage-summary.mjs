// Turns coverage/coverage-summary.json (written by `pnpm test:coverage`) into a Markdown table, one row per package.
// In CI the table goes to the job summary ($GITHUB_STEP_SUMMARY); locally it is printed.
import { appendFileSync, existsSync, readFileSync } from "node:fs";

const metrics = ["lines", "statements", "functions", "branches"];
if (!existsSync("coverage/coverage-summary.json")) {
  console.log("No coverage/coverage-summary.json: the test run did not get as far as the report.");
  process.exit(0);
}
const summary = JSON.parse(readFileSync("coverage/coverage-summary.json", "utf8"));

const byPackage = new Map();
for (const [file, entry] of Object.entries(summary)) {
  if (file === "total") continue;
  const name = file.match(/\/(?:apps|packages)\/([^/]+)\//)?.[1] ?? "other";
  const sums = byPackage.get(name) ?? Object.fromEntries(metrics.map((m) => [m, { covered: 0, total: 0 }]));
  for (const m of metrics) {
    sums[m].covered += entry[m].covered;
    sums[m].total += entry[m].total;
  }
  byPackage.set(name, sums);
}

const pct = ({ covered, total }) => (total === 0 ? "n/a" : `${((covered / total) * 100).toFixed(1)}%`);
const rows = [...byPackage].sort(([a], [b]) => a.localeCompare(b));
const lines = [
  "## Test coverage",
  "",
  "| Package | Lines | Statements | Functions | Branches |",
  "| --- | ---: | ---: | ---: | ---: |",
  ...rows.map(([name, sums]) => `| ${name} | ${metrics.map((m) => pct(sums[m])).join(" | ")} |`),
  `| **total** | ${metrics.map((m) => `**${summary.total[m].pct}%**`).join(" | ")} |`,
  "",
];

const out = lines.join("\n");
// biome-ignore lint/suspicious/noUndeclaredEnvVars: set by GitHub Actions on the runner, not a turbo task input
const stepSummary = process.env.GITHUB_STEP_SUMMARY;
if (stepSummary) appendFileSync(stepSummary, out);
else console.log(out);
