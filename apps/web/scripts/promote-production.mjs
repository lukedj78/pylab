// Production deploys in batches (.github/workflows/deploy.yml, hourly and by hand). Vercel deploys only the
// `production` branch (apps/web/vercel.json); this script moves that branch forward to the newest commit on main whose
// full CI suite passed (the "CI" workflow on a push to main), and does nothing when production already has it. With
// DEPLOY_HEAD=true it takes main's newest commit instead, without waiting for the suite (a hotfix).
//
// Why: every merge to main used to deploy on its own, and on 14 December 2026 the Hobby plan's 100 deployments a day
// ran out, so fixes already on main stayed offline. One deploy an hour at most stays well under it.
//
// The branch only ever moves forward along main (a plain push, never a force-push): if production is ahead of the
// candidate, nothing happens; if it is not on main's history, the run fails for a person to look at.
import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";

/**
 * What to do with the `production` branch. `target` is the commit to deploy (null when none qualifies), `production`
 * the branch's commit (null when the branch does not exist yet); `isAncestor(a, b)` says whether a is in b's history.
 */
export function decide({ target, production, isAncestor }) {
  if (!target) return { action: "skip", reason: "no commit on main has passed the full CI suite yet" };
  if (!production) return { action: "push", reason: `create production at ${target}` };
  if (production === target) return { action: "skip", reason: `production is already at ${target}` };
  if (isAncestor(target, production)) {
    return { action: "skip", reason: `production (${production}) is already past ${target}` };
  }
  if (!isAncestor(production, target)) {
    return { action: "fail", reason: `production (${production}) is not in main's history: move it by hand` };
  }
  return { action: "push", reason: `move production from ${production} to ${target}` };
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

/** The head commit of the newest successful "CI" run on a push to main, or null. */
async function newestGreenMain(repository, token) {
  const url = `https://api.github.com/repos/${repository}/actions/workflows/ci.yml/runs?branch=main&event=push&status=success&per_page=1`;
  const response = await fetch(url, {
    headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json" },
  });
  if (!response.ok) throw new Error(`GitHub answered ${response.status} for the CI runs on main`);
  const { workflow_runs: runs } = await response.json();
  return runs[0]?.head_sha ?? null;
}

async function main() {
  const { GITHUB_REPOSITORY: repository, GH_TOKEN: token, DEPLOY_HEAD: head } = process.env;
  if (!repository || !token) throw new Error("GITHUB_REPOSITORY and GH_TOKEN are needed");
  git("fetch", "--quiet", "origin", "main");
  const production = git("ls-remote", "origin", "refs/heads/production").split(/\s/)[0] || null;
  if (production) git("fetch", "--quiet", "origin", "production");
  const target = head === "true" ? git("rev-parse", "origin/main") : await newestGreenMain(repository, token);
  if (target) git("cat-file", "-e", `${target}^{commit}`);
  const decision = decide({ target, production, isAncestor });
  console.log(`[deploy] ${decision.action}: ${decision.reason}`);
  if (decision.action === "fail") process.exitCode = 1;
  if (decision.action === "push") git("push", "origin", `${target}:refs/heads/production`);
}

// Run as a script (not imported by the tests). Compared as real paths, so a space or a symlink in the runner's
// workspace cannot make the job skip its work and still pass.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) await main();
