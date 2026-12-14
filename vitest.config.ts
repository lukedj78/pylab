import { defineConfig } from "vitest/config";

/**
 * Coverage for the whole monorepo in one run (`pnpm test:coverage`): every package keeps its own Vitest config
 * (timeouts for PGlite and so on) as a project, and v8 measures them together.
 *
 * Only the logic that decides a learner's level is held to a floor: the placement engine and level mapping, the
 * learner model, the progress rules, the paths and the review and feedback logic. A drop below it fails CI. The rest
 * is reported, not enforced here: the pages of apps/web are the end-to-end tests' job, not the unit tests'. Their
 * coverage (`pnpm --filter @pylab/web e2e:coverage`) is joined to this one by scripts/coverage-merge.mjs, which holds
 * the total of both to its own floor in CI.
 *
 * Besides that floor ("acceptable": it only stops a drop), the service packages, the database and the web app's lib and
 * agent code have a lower one. The "useful" level to aim for: level logic 100/95, services 95/85, db 90/80, web lib and
 * agent 80/80 (lines/branches).
 */
const critical = [
  "assessment",
  "exam",
  "learner-model",
  "progress-policy",
  "progress-signs",
  "paths",
  "review",
  "feedback",
];
const floor = { lines: 95, statements: 95, functions: 95, branches: 85 };
const services = { lines: 90, statements: 90, branches: 75 };
const db = { lines: 85, statements: 85, branches: 72 };
// Measured at 75% lines and 75% branches (the agent's tools and channel, the email and notification code); a
// floor against drops, with room for the runner measuring a little lower.
const webCode = { lines: 70, statements: 70, branches: 70 };

export default defineConfig({
  test: {
    projects: ["apps/*", "packages/*"],
    coverage: {
      provider: "v8",
      include: ["apps/web/{agent,app,lib,i18n}/**/*.{ts,tsx}", "packages/*/src/**/*.{ts,tsx}"],
      // The developer pages exist only in `next dev` (every build answers 404 there): nothing to measure.
      exclude: ["**/*.test.{ts,tsx}", "**/*.d.ts", "apps/web/app/[[]locale]/dev/**"],
      reporter: ["text-summary", "json-summary", "json", "html"],
      thresholds: {
        ...Object.fromEntries(critical.map((name) => [`packages/${name}/src/**`, floor])),
        "packages/services/src/**": services,
        "packages/db/src/**": db,
        "apps/web/{lib,agent}/**": webCode,
      },
    },
  },
});
