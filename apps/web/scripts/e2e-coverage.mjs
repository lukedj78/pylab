// The end-to-end tests' coverage: `pnpm e2e:coverage` builds the app with browser source maps, runs the Playwright tests
// with V8 coverage on (Node for the server, Chromium for the browser) and writes one report for the app's own source
// files to coverage/e2e (coverage-report.json: every line of code with the times it ran). scripts/coverage-merge.mjs at the repo root puts
// it together with the unit tests' coverage. `--report-only` skips the build and the run (the data is already there).
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { encodedMappings, FlattenMap } from "@jridgewell/trace-mapping";
import MCR from "monocart-coverage-reports";

const web = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const repo = resolve(web, "../..");
const serverDir = join(web, "coverage", "e2e-server");
const clientDir = join(web, "coverage", "e2e-client");
const outputDir = join(web, "coverage", "e2e");

function run(command, args, env = {}) {
  const result = spawnSync(command, args, { cwd: web, stdio: "inherit", env: { ...process.env, ...env } });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (!process.argv.includes("--report-only")) {
  for (const dir of [serverDir, clientDir, outputDir]) rmSync(dir, { recursive: true, force: true });
  run("pnpm", ["build"], { E2E_COVERAGE: "1" });
  // Traces cost a third of the run and say nothing about coverage; CI keeps them for a failing test.
  const trace = process.env.CI ? [] : ["--trace", "off"];
  run("pnpm", ["exec", "playwright", "test", ...trace], { E2E_COVERAGE: "1" });
}

/** The repo's own source files: the app and the workspace packages, not node_modules or generated code. */
const isSource = (path) =>
  /^(apps\/web\/(app|lib|agent|i18n|components)|packages\/[^/]+\/src)\//.test(path) &&
  !/\.(test|e2e)\.tsx?$/.test(path);

const mcr = MCR({
  name: "PyLab e2e coverage",
  outputDir,
  reports: ["v8-json", "console-summary"],
  logging: process.env.MCR_DEBUG ? "debug" : "info",
  sourcePath: (filePath) => {
    // Sources arrive as "[project]/apps/web/x.ts" (Turbopack, from the repo root), as a file URL, or relative to the
    // folder this script runs from: all of them become paths from the repo root.
    if (filePath.startsWith("[project]/")) return filePath.slice("[project]/".length);
    if (/^(apps|packages)\//.test(filePath)) return filePath;
    if (filePath.startsWith(".next/")) return `apps/web/${filePath}`;
    const absolute = filePath.startsWith("file://") ? fileURLToPath(filePath) : resolve(web, filePath);
    return relative(repo, absolute).replaceAll("\\", "/");
  },
  sourceFilter: (sourcePath) => {
    return isSource(sourcePath);
  },
});

/** The source map a bundle names in its last line (`//# sourceMappingURL=…`), read from the build's files. */
function attachSourceMap(entry, file) {
  if (!existsSync(file)) return false;
  entry.source ??= readFileSync(file, "utf8");
  const named = entry.source.match(/\/\/# sourceMappingURL=(\S+)\s*$/);
  if (!named) return false;
  const mapFile = join(dirname(file), decodeURIComponent(named[1]));
  if (!existsSync(mapFile)) return false;
  // Turbopack writes "index" maps (sections): one flat map is what the converter reads best.
  const flat = new FlattenMap(JSON.parse(readFileSync(mapFile, "utf8")), pathToFileURL(mapFile).href);
  entry.sourceMap = {
    version: 3,
    // Plain paths: names like "app/[locale]/(app)" come out of the flattening percent-encoded.
    sources: flat.sources.map((source) => (source?.startsWith("file://") ? fileURLToPath(source) : source)),
    sourcesContent: flat.sourcesContent,
    names: flat.names,
    mappings: encodedMappings(flat),
  };
  return true;
}

// The server: what Node wrote when it exited, only the build's own bundles.
if (existsSync(serverDir)) {
  for (const name of readdirSync(serverDir)) {
    if (!name.endsWith(".json")) continue;
    const dump = JSON.parse(readFileSync(join(serverDir, name), "utf8"));
    const entries = [];
    for (const entry of dump.result) {
      if (!entry.url.startsWith("file://") || !/\/\.next\/server\//.test(entry.url)) continue;
      if (attachSourceMap(entry, fileURLToPath(entry.url))) entries.push(entry);
    }
    if (entries.length > 0) await mcr.add(entries);
  }
}

// The browser: the pages' scripts, from /_next/static/… in the build.
if (existsSync(clientDir)) {
  for (const name of readdirSync(clientDir)) {
    const entries = [];
    for (const entry of JSON.parse(readFileSync(join(clientDir, name), "utf8"))) {
      const match = entry.url.match(/\/_next\/(static\/[^?#]+)/);
      if (match && attachSourceMap(entry, join(web, ".next", match[1]))) entries.push(entry);
    }
    if (entries.length > 0) await mcr.add(entries);
  }
}

await mcr.generate();
