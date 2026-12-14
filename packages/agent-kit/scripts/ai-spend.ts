/**
 * Month-to-date Anthropic spend, from Anthropic's own Cost API, against the monthly budget.
 *
 *   pnpm ai:spend                 this month, by model
 *   pnpm ai:spend 2026-11         another month (within the last 365 days, from 2026-01 on)
 *
 * Needs ANTHROPIC_ADMIN_API_KEY (an Admin API key, sk-ant-admin…, created by an organization admin in the Claude
 * Console; never the app's ANTHROPIC_API_KEY). Optional: AI_ANTHROPIC_MONTHLY_BUDGET_USD (default 200),
 * AI_BUDGET_WARN_AT (default 0.8), ANTHROPIC_SPEND_API_KEY_ID to count only PyLab's key when the organization has
 * other keys. Exit code 0 under the warning line, 1 at or above it, 2 at or above the budget: a cron or CI job can
 * alert on it.
 *
 * Figures lag: data lands within about 4 hours, at most 24. `amount` is after discounts and before credits.
 */
import Anthropic from "@anthropic-ai/sdk";

const adminKey = process.env.ANTHROPIC_ADMIN_API_KEY?.trim();
if (!adminKey) {
  console.error(
    "ANTHROPIC_ADMIN_API_KEY is not set (an Admin API key from the Claude Console, Settings → Admin keys).",
  );
  process.exit(3);
}
const budget = Number(process.env.AI_ANTHROPIC_MONTHLY_BUDGET_USD || 200);
const warnAt = Number(process.env.AI_BUDGET_WARN_AT || 0.8);
const apiKeyId = process.env.ANTHROPIC_SPEND_API_KEY_ID?.trim();

const arg = process.argv[2];
const now = new Date();
const picked = arg?.match(/^(\d{4})-(\d{2})$/);
const year = picked ? Number(picked[1]) : now.getUTCFullYear();
const month = picked ? Number(picked[2]) : now.getUTCMonth() + 1;
const start = new Date(Date.UTC(year, month - 1, 1));
const nextMonth = new Date(Date.UTC(year, month, 1));
const end = nextMonth < now ? nextMonth : now;

const client = new Anthropic({ apiKey: adminKey });
const byModel = new Map<string, { cents: number; requests: number }>();
let refreshedNote = "";
try {
  for await (const item of client.beta.organization.analytics.cost.list({
    starting_at: start.toISOString(),
    ending_at: end.toISOString(),
    group_by: ["model"],
    ...(apiKeyId ? { api_key_ids: [apiKeyId] } : {}),
    limit: 1000,
  })) {
    const model = item.group.model ?? "(other)";
    const row = byModel.get(model) ?? { cents: 0, requests: 0 };
    row.cents += Number(item.cost.amount);
    row.requests += item.cost.requests ?? 0;
    byModel.set(model, row);
  }
} catch (error) {
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    console.error("The Cost API refused the key: it must be an Admin API key of the organization.");
  } else if (error instanceof Anthropic.APIError) {
    console.error(`Cost API error ${error.status}: ${error.message}`);
  } else {
    console.error(error);
  }
  process.exit(3);
}
if (byModel.size === 0) refreshedNote = " (no data yet for this range: it can take up to 24 hours to land)";

const totalUsd = [...byModel.values()].reduce((sum, r) => sum + r.cents, 0) / 100;
const label = start.toISOString().slice(0, 7);
console.log(
  `Anthropic spend ${label}${apiKeyId ? ` (key ${apiKeyId})` : ""}, through ${end.toISOString()}${refreshedNote}`,
);
for (const [model, r] of [...byModel.entries()].sort((a, b) => b[1].cents - a[1].cents)) {
  console.log(`  ${model.padEnd(24)} $${(r.cents / 100).toFixed(2).padStart(9)}  ${r.requests} requests`);
}
const share = budget > 0 ? totalUsd / budget : 0;
const width = 30;
const filled = Math.min(width, Math.round(share * width));
console.log(
  `  ${"total".padEnd(24)} $${totalUsd.toFixed(2).padStart(9)}  of $${budget} [${"#".repeat(filled)}${".".repeat(width - filled)}] ${Math.round(share * 100)}%`,
);
if (share >= 1) {
  console.log("  Over budget: the app sends Claude calls through the AI Gateway (when AI_FALLBACK=gateway).");
  process.exit(2);
}
if (share >= warnAt) {
  console.log(`  Above ${Math.round(warnAt * 100)}% of the budget.`);
  process.exit(1);
}
