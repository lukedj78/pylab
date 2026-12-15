// Production deploys in batches (hourly, run by Claude on Luca's Mac with the Vercel CLI already signed in there: no token
// is stored on GitHub; VERCEL_CLI points at that CLI, VERCEL_ORG_ID and VERCEL_PROJECT_ID pick the project). Git pushes do not deploy (apps/web/vercel.json: deploymentEnabled false). This script takes the
// newest commit on main whose full CI suite passed (the "CI" workflow run by the nightly schedule or on request, never the
// quick run of a merge: see .github/workflows/ci.yml) and, when production does not
// have it yet, deploys it with the Vercel CLI (`vercel deploy --prod`, signed in on the Mac), then
// moves the `production` branch there. That branch is only a marker of what is live: nothing builds from it. With DEPLOY_HEAD=true the script
// takes main's newest commit instead, without waiting for the suite (a hotfix). The very first run, with no marker yet,
// deploys the newest green commit and sets the marker there.
//
// Why: every merge to main used to deploy on its own, and on 14 December 2026 Vercel's limits on the Hobby plan ran out,
// so fixes already on main stayed offline. One deploy an hour at most stays well under them. A failed deploy (a build
// error, a rate limit) leaves the marker where it was, so the next hour tries again.
//
// The marker only ever moves forward along main (a plain push, never a force-push): if production is ahead of the
// candidate, nothing happens; if it is not on main's history, the run fails for a person to look at.
import { execFileSync } from "node:child_process";
import { mkdtempSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/**
 * Whether to deploy. `target` is the commit to deploy (null when none qualifies), `production` the marker's commit, what
 * is live (null before the first run); `isAncestor(a, b)` says whether a is in b's history. "push" means deploy `target`, then move the marker there.
 */
export function decide({ target, production, isAncestor }) {
  if (!target) return { action: "skip", reason: "no commit on main has passed the full CI suite yet" };
  // Without a marker nothing says what is live: deploy the candidate and start the marker there.
  if (!production) return { action: "push", reason: `first deploy, at ${target}` };
  if (production === target) return { action: "skip", reason: `production is already at ${target}` };
  if (isAncestor(target, production)) {
    return { action: "skip", reason: `production (${production}) is already past ${target}` };
  }
  if (!isAncestor(production, target)) {
    return { action: "fail", reason: `production (${production}) is not in main's history: move it by hand` };
  }
  return { action: "push", reason: `deploy ${target} (production is at ${production})` };
}

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();

function isAncestor(a, b) {
  try {
    execFileSync("git", ["merge-base", "--is-ancestor", a, b]);
    return true;
  } catch {
    return false;
  }
}

/** The head commit of the newest of these successful "CI" runs ({ head_sha, created_at }), or null. */
export function newestGreen(runs) {
  const sorted = [...runs].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  return sorted[0]?.head_sha ?? null;
}

/** The full suite is the schedule's run and the one started by hand (workflow_dispatch). */
async function newestGreenMain(repository, token) {
  const runs = [];
  for (const event of ["schedule", "workflow_dispatch"]) {
    const url = `https://api.github.com/repos/${repository}/actions/workflows/ci.yml/runs?branch=main&event=${event}&status=success&per_page=1`;
    const response = await fetch(url, {
      headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json" },
    });
    if (!response.ok) throw new Error(`GitHub answered ${response.status} for the CI runs on main`);
    runs.push(...(await response.json()).workflow_runs);
  }
  return newestGreen(runs);
}

async function main() {
  const { GITHUB_REPOSITORY: repository, GH_TOKEN: token, DEPLOY_HEAD: head } = process.env;
  if (!repository || !token) throw new Error("GITHUB_REPOSITORY and GH_TOKEN are needed");
  git("fetch", "--quiet", "origin", "main");
  const production = git("ls-remote", "origin", "refs/heads/production").split(/\s/)[0] || null;
  if (production) git("fetch", "--quiet", "origin", "production");
  const target = head === "true" ? git("rev-parse", "origin/main") : await newestGreenMain(repository, token);
  if (target) git("cat-file", "-e", `${target}^{commit}`);
  // A green run whose commit is no longer on main (main rewritten since) is never deployed.
  if (target && !isAncestor(target, "origin/main")) throw new Error(`${target} is not in main's history`);
  const decision = decide({ target, production, isAncestor });
  console.log(`[deploy] ${decision.action}: ${decision.reason}`);
  if (decision.action === "fail") process.exitCode = 1;
  if (decision.action !== "push") return;
  // Deploy exactly that commit, from a clean checkout: the CLI uploads the working tree and Vercel builds it (the
  // project's settings apply: root apps/web, and the build applies pending migrations first).
  // In a throwaway worktree, never in the current folder: run from a person's clone, a clean there would delete
  // .env.local, .vercel and node_modules.
  const dir = mkdtempSync(join(tmpdir(), "pylab-deploy-"));
  git("worktree", "add", "--quiet", "--detach", dir, target);
  // The CLI named by VERCEL_CLI (the one signed in on the Mac), else the pinned one through npx (VERCEL_TOKEN in the
  // environment, never a --token argument); the GitHub token stays out.
  const cli = process.env.VERCEL_CLI ? [process.env.VERCEL_CLI] : ["npx", "--yes", "vercel@65.0.0"];
  const { GH_TOKEN: _github, ...cliEnv } = process.env;
  try {
    execFileSync(cli[0], [...cli.slice(1), "deploy", "--prod", "--yes"], { stdio: "inherit", env: cliEnv, cwd: dir });
  } finally {
    git("worktree", "remove", "--force", dir);
  }
  git("push", "origin", `${target}:refs/heads/production`);
  console.log(`[deploy] production is now ${target}`);
}

// Run as a script (not imported by the tests). Compared as real paths, so a space or a symlink in the runner's
// workspace cannot make the job skip its work and still pass.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) await main();
