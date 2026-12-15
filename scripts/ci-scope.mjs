// What a change needs in CI beyond the unit tests of the packages it touches (turbo --affected covers those):
//   node scripts/ci-scope.mjs <base> <head>   prints `items=true|false` and `e2e=<spec files>` for $GITHUB_OUTPUT
//   node scripts/ci-scope.mjs --self-test
// `e2e` is a space-separated list of spec files (paths from apps/web), `ALL` when the change can break anything (the
// lockfile, the config, the test helpers) or the diff cannot be read, and empty when no browser is needed (docs, tests
// only, content). The full suite (nightly, on request) always runs every spec; this is the cheap tier for PRs and merges.
// A path matching no rule falls back to SMOKE, so a change is never left without a browser check by omission.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SPECS_DIR = "apps/web/e2e";

const SMOKE = ["smoke", "a11y"];

/** [pattern on the path, spec names]. Every rule that matches adds its specs. */
const RULES = [
  [/admin/i, ["admin", "admin-phone"]],
  [/exam/i, ["exam", "exam-p2", "exam-p3", "exam-project", "exam-retry"]],
  [/account|passkey/i, ["account", "account-data", "passkey"]],
  [/profile|avatar/i, ["profile"]],
  [/review/i, ["review"]],
  [/practice/i, ["practice"]],
  [/(^|\/)paths?(\/|\.|$)/i, ["path"]],
  [/placement|assessment/i, ["placement"]],
  [/tutor|agent/i, ["tutor"]],
  [/milestone/i, ["milestones"]],
  [/lesson|curriculum|learner-model|progress|feedback|components\/code/i, ["learner", "p3", "p4", "p5"]],
  [/auth|access|invite|sign-in|session/i, ["access", "passkey", "smoke"]],
  [/font/i, ["fonts"]],
  [/resilience|maintenance|error/i, ["resilience"]],
  [/third-party/i, ["third-party"]],
  [/tab-bar|components\/app|shell/i, ["tab-bar", "a11y"]],
];

/** Paths that can break any spec: dependencies, build and test configuration, the helpers every spec shares. */
const EVERYTHING = [
  /^pnpm-lock\.yaml$/,
  /^package\.json$/,
  /^apps\/web\/(package\.json|next\.config\.ts|playwright\.config\.ts|proxy\.ts|instrumentation\.ts)$/,
  /^apps\/web\/e2e\/(?!.*\.e2e\.ts$)/,
  /^apps\/web\/scripts\/(copy-pyodide|font-aliases|migrate-on-deploy)/, // the build runs or imports these
  /^packages\/db\//, // including its scripts: the e2e server is packages/db/scripts/e2e-server.ts
];

/** Paths that never need a browser. */
const NO_BROWSER = [
  /^(docs|\.workflow)\//,
  /\.(md|mdx|txt)$/,
  /(^|\/)test\//,
  /\.test\.tsx?$/,
  /^\.github\/(?!workflows\/)/,
  /^scripts\//,
  /^apps\/web\/(evals|scripts)\//,
  /^packages\/[^/]+\/scripts\//,
];

const ITEMS = /^packages\/(curriculum|sandbox)\//;

export function scope(files, specExists = (name) => existsSync(join(root, SPECS_DIR, `${name}.e2e.ts`))) {
  const items = files.some((file) => ITEMS.test(file));
  const picked = new Set();
  for (const file of files) {
    const spec = file.match(/^apps\/web\/e2e\/([\w-]+)\.e2e\.ts$/);
    if (spec) {
      picked.add(spec[1]);
      continue;
    }
    if (EVERYTHING.some((pattern) => pattern.test(file)) && !/(^|\/)test\//.test(file) && !/\.test\.tsx?$/.test(file))
      return { items, e2e: "ALL" };
    if (NO_BROWSER.some((pattern) => pattern.test(file))) continue;
    const specs = RULES.filter(([pattern]) => pattern.test(file)).flatMap(([, names]) => names);
    for (const name of specs.length > 0 ? specs : SMOKE) picked.add(name);
  }
  const names = [...picked].filter(specExists).sort();
  return { items, e2e: names.map((name) => `${SPECS_DIR.replace(/^apps\/web\//, "")}/${name}.e2e.ts`).join(" ") };
}

function changedFiles(base, head) {
  return execFileSync("git", ["diff", "--name-only", `${base}...${head}`], { cwd: root, encoding: "utf8" })
    .split("\n")
    .filter(Boolean);
}

function selfTest() {
  const all = () => true;
  const cases = [
    [["docs/a.md", "README.md"], { items: false, e2e: "" }],
    [["apps/web/lib/x.test.ts", "packages/db/test/y.test.ts"], { items: false, e2e: "" }],
    [["apps/web/e2e/p3.e2e.ts"], { items: false, e2e: "e2e/p3.e2e.ts" }],
    [["packages/db/scripts/e2e-server.ts"], { items: false, e2e: "ALL" }],
    [["apps/web/scripts/copy-pyodide.mjs"], { items: false, e2e: "ALL" }],
    [["pnpm-lock.yaml"], { items: false, e2e: "ALL" }],
    [["apps/web/e2e/outbox.ts"], { items: false, e2e: "ALL" }],
    [
      ["packages/curriculum/src/p3/a.ts"],
      { items: true, e2e: "e2e/learner.e2e.ts e2e/p3.e2e.ts e2e/p4.e2e.ts e2e/p5.e2e.ts" },
    ],
    [["apps/web/app/[locale]/(admin)/app/page.tsx"], { items: false, e2e: "e2e/admin.e2e.ts e2e/admin-phone.e2e.ts" }],
    [["apps/web/lib/cn.ts"], { items: false, e2e: "e2e/a11y.e2e.ts e2e/smoke.e2e.ts" }],
    [["packages/sandbox/src/x.ts", "apps/web/lib/cn.ts"], { items: true, e2e: "e2e/a11y.e2e.ts e2e/smoke.e2e.ts" }],
  ];
  let failed = 0;
  for (const [files, expected] of cases) {
    const got = scope(files, all);
    if (got.items !== expected.items || got.e2e !== expected.e2e) {
      failed++;
      console.error(
        `ci-scope self-test: ${JSON.stringify(files)} -> ${JSON.stringify(got)}, expected ${JSON.stringify(expected)}`,
      );
    }
  }
  if (!existsSync(join(root, SPECS_DIR)) || readdirSync(join(root, SPECS_DIR)).every((f) => !f.endsWith(".e2e.ts"))) {
    failed++;
    console.error(`ci-scope self-test: no spec found in ${SPECS_DIR}`);
  }
  if (failed > 0) process.exit(1);
  console.log("ci-scope self-test: ok");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [base, head] = process.argv.slice(2);
  if (base === "--self-test") selfTest();
  else {
    let result;
    try {
      if (!base || !head) throw new Error("no base or head");
      result = scope(changedFiles(base, head));
    } catch (error) {
      // The diff cannot be read (a force-push, a shallow clone): run everything rather than nothing.
      console.error(`ci-scope: ${error.message}; running every spec`);
      result = { items: true, e2e: "ALL" };
    }
    console.log(`items=${result.items}`);
    console.log(`e2e=${result.e2e}`);
  }
}
