#!/usr/bin/env node
// Post-deploy smoke test: `node scripts/smoke.mjs https://<deployment>` (or SMOKE_URL=…). GET requests only, no
// account, no model call, nothing written; the sandbox check needs CRON_SECRET (below).
// For a protected Vercel preview, pass the bypass token: VERCEL_AUTOMATION_BYPASS_SECRET=… node scripts/smoke.mjs <url>.
// The sandbox check boots real Vercel sandboxes (a few seconds, a little cost), so it is the one that needs a secret:
// CRON_SECRET=… node scripts/smoke.mjs <url>. Without it the check fails, loudly; SMOKE_SKIP_SANDBOX=1 leaves it out.
// Exit code 0 when every check passes, 1 otherwise.

// biome-ignore lint/suspicious/noUndeclaredEnvVars: a local script, not a turbo task
const base = (process.argv[2] ?? process.env.SMOKE_URL ?? "").replace(/\/+$/, "");
if (!/^https?:\/\//.test(base)) {
  console.error("usage: node scripts/smoke.mjs https://<deployment-url>");
  process.exit(1);
}
const https = base.startsWith("https://");
const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
// biome-ignore lint/suspicious/noUndeclaredEnvVars: a local script, not a turbo task
const cronSecret = process.env.CRON_SECRET;
// biome-ignore lint/suspicious/noUndeclaredEnvVars: a local script, not a turbo task
const skipSandbox = process.env.SMOKE_SKIP_SANDBOX === "1";

async function hit(path, init = {}) {
  const headers = { "user-agent": "pylab-smoke/1", ...(init.headers ?? {}) };
  if (bypass) headers["x-vercel-protection-bypass"] = bypass;
  const started = Date.now();
  const response = await fetch(`${base}${path}`, {
    redirect: "manual",
    ...init,
    headers,
    signal: init.signal ?? AbortSignal.timeout(20_000),
  });
  const body = await response.text();
  return { status: response.status, headers: response.headers, body, ms: Date.now() - started };
}

/** Extra lines printed under the check that produced them (timings). */
const notes = [];

/** Each check returns null when it passes, or the reason it failed. */
const checks = [
  [
    "health: database answers as the app role",
    async () => {
      const r = await hit("/api/health");
      if (r.status !== 200) return `status ${r.status}`;
      return JSON.parse(r.body).db === "ok" ? null : `body ${r.body}`;
    },
  ],
  [
    "landing (it) renders",
    async () => {
      const r = await hit("/it");
      if (r.status !== 200) return `status ${r.status}${r.status === 503 ? " (down?)" : ""}`;
      return r.body.includes("PyLab") ? null : "no 'PyLab' in the page";
    },
  ],
  ["landing (en) renders", async () => ((await hit("/en")).status === 200 ? null : "not 200")],
  [
    "security headers",
    async () => {
      const r = await hit("/en");
      const missing = [
        ["x-frame-options", "SAMEORIGIN"],
        ["x-content-type-options", "nosniff"],
        ["referrer-policy", "strict-origin-when-cross-origin"],
        ["permissions-policy", "microphone=()"],
        ...(https ? [["strict-transport-security", "max-age="]] : []),
      ].filter(([name, part]) => !(r.headers.get(name) ?? "").includes(part));
      return missing.length === 0 ? null : `missing ${missing.map(([n]) => n).join(", ")}`;
    },
  ],
  [
    "the app sends a signed-out visitor to sign-in",
    async () => {
      const r = await hit("/it/app");
      const to = r.headers.get("location") ?? "";
      return r.status >= 300 && r.status < 400 && to.includes("/it/sign-in") ? null : `status ${r.status} → ${to}`;
    },
  ],
  [
    "auth API answers",
    async () => {
      const r = await hit("/api/auth/ok");
      return r.status === 200 ? null : `status ${r.status}`;
    },
  ],
  [
    "cron refuses a call without the secret",
    async () => {
      const r = await hit("/api/cron/daily");
      return r.status === 401 ? null : `status ${r.status} (expected 401)`;
    },
  ],
  [
    "sandbox check refuses a call without the secret",
    async () => {
      const r = await hit("/api/health/sandbox");
      return r.status === 401 ? null : `status ${r.status} (expected 401)`;
    },
  ],
  ...(skipSandbox
    ? []
    : [
        [
          "sandbox: hidden tests, limits and harness socket refusal on the real runner (Vercel Sandbox)",
          async () => {
            if (!cronSecret) return "CRON_SECRET not set (or SMOKE_SKIP_SANDBOX=1 to leave this check out)";
            const r = await hit("/api/health/sandbox", {
              headers: { authorization: `Bearer ${cronSecret}` },
              signal: AbortSignal.timeout(130_000),
            });
            let report;
            try {
              report = JSON.parse(r.body);
            } catch {
              return `status ${r.status}, not JSON`;
            }
            if (r.status !== 200 && !report.checks) return `status ${r.status}: ${report.error ?? "no report"}`;
            if (report.runner !== "vercel") return `runner is ${report.runner ?? "unknown"}, expected vercel`;
            const failed = (report.checks ?? []).filter((c) => !c.ok).map((c) => `${c.name} (${c.detail ?? "failed"})`);
            if (r.status !== 200 || failed.length > 0)
              return `status ${r.status}; failed: ${failed.join("; ") || report.error}`;
            notes.push(...report.checks.map((c) => `${c.name}: ${c.ms} ms`));
            return null;
          },
        ],
      ]),
];

let failures = 0;
console.log(`smoke test against ${base}\n`);
for (const [name, run] of checks) {
  let reason;
  try {
    reason = await run();
  } catch (error) {
    reason = error instanceof Error ? error.message : String(error);
  }
  if (reason) failures += 1;
  console.log(`${reason ? "✗" : "✓"} ${name}${reason ? ` — ${reason}` : ""}`);
  for (const note of notes.splice(0)) console.log(`    ${note}`);
}
console.log(`\n${checks.length - failures}/${checks.length} passed`);
process.exit(failures === 0 ? 0 : 1);
