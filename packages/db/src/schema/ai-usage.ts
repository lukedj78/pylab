import { sql } from "drizzle-orm";
import { boolean, check, index, integer, numeric, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * The AI spend ledger : one row per model call, with its token usage and the cost
 * estimated from list prices (@pylab/agent-kit). Every server instance writes here, so the monthly total the budget
 * switch reads is the same everywhere, and the admin page sums it by month, agent, provider and model.
 *
 * No user id and no content: a row says what ran and what it cost, never what was said, and never who asked by id.
 * `user_ref` is an HMAC of the user id under the server secret (cut to 16 hex characters): enough to count how many
 * distinct people spent in a month, not to find one, and no page shows it. So the table has no row-level security
 * (nothing in it is a person's data to read back), and the application role may only add and read rows (0001 revokes
 * UPDATE and DELETE): the ledger is append-only.
 */
export const aiUsage = pgTable(
  "ai_usage",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    /** When the call finished. Months are UTC calendar months, as the budget counts them. */
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
    /** What the spend was for: a model task (chat, assess, generate). */
    task: text("task").notNull(),
    /** anthropic, gateway or openai-compatible. */
    provider: text("provider").notNull(),
    /** The kind of call, a key of AI_CALLS (`hint`, `traceback_explain`, ...); null for rows from before it was kept or from callers that do not say. */
    purpose: text("purpose"),
    /** An irreversible reference to who asked (`userRefOf` in agent-kit), never a user id; null when not known. */
    userRef: text("user_ref"),
    /** The id the provider was called with, e.g. claude-haiku-5-5 or anthropic/claude-sonnet-5.5. */
    model: text("model").notNull(),
    inputTokens: integer("input_tokens").notNull().default(0),
    cacheReadTokens: integer("cache_read_tokens").notNull().default(0),
    cacheWriteTokens: integer("cache_write_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    /** Estimated USD at list prices; null when the model has no known price. */
    costUsd: numeric("cost_usd", { precision: 12, scale: 6, mode: "number" }),
    /** True when the call went to the fallback route (the Gateway) instead of Anthropic. */
    fallback: boolean("fallback").notNull().default(false),
  },
  (t) => [
    // The budget switch sums one provider's month on every Anthropic call; the page sums a month.
    index("ai_usage_provider_at_idx").on(t.provider, t.at),
    index("ai_usage_at_idx").on(t.at),
    check(
      "ai_usage_tokens_check",
      sql`${t.inputTokens} >= 0 and ${t.cacheReadTokens} >= 0 and ${t.cacheWriteTokens} >= 0 and ${t.outputTokens} >= 0`,
    ),
    check("ai_usage_cost_check", sql`${t.costUsd} is null or ${t.costUsd} >= 0`),
  ],
);
