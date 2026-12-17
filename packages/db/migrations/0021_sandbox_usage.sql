CREATE TABLE "sandbox_usage" (
	"month" text PRIMARY KEY NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "sandbox_usage_count_check" CHECK ("sandbox_usage"."count" >= 0),
	CONSTRAINT "sandbox_usage_month_check" CHECK ("sandbox_usage"."month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')
);
--> statement-breakpoint
ALTER TABLE "code_submissions" ADD CONSTRAINT "code_submissions_server_pass_check" CHECK (not "code_submissions"."passed" or "code_submissions"."runner" = 'server' or "code_submissions"."code" is null) NOT VALID;
--> statement-breakpoint
-- NOT VALID above: new and updated rows must obey it; rows stored from a browser report before #6 stay as history
-- (they no longer solve an item: the practice queries read only server runs). Postgres checks a NOT VALID constraint
-- again when such a row is updated: the daily retention job only clears its code, which "code is null" allows.
-- Hand-written below this line (drizzle-kit does not manage grants). A monthly counter of the server sandboxes created:
-- no row-level security (counts only, no user id, no content), written by the grading code and read by the admin page.
-- The application role may add a month and count up; it never deletes one (the default privileges of 0000 also grant
-- DELETE, revoked here).
GRANT SELECT, INSERT, UPDATE ON "sandbox_usage" TO app_rls;
--> statement-breakpoint
REVOKE DELETE, TRUNCATE ON "sandbox_usage" FROM app_rls;
