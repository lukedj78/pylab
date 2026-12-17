CREATE TABLE "ai_project_calls" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"attempt_id" uuid NOT NULL,
	"run_id" text NOT NULL,
	"status" text NOT NULL,
	"reserved_usd" numeric(12, 8) NOT NULL,
	"cost_usd" numeric(12, 8),
	"input_tokens" integer,
	"output_tokens" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"settled_at" timestamp with time zone,
	CONSTRAINT "ai_project_calls_status_check" CHECK ("ai_project_calls"."status" in ('reserved', 'settled', 'failed', 'refused', 'rejected')),
	CONSTRAINT "ai_project_calls_reserved_check" CHECK ("ai_project_calls"."reserved_usd" >= 0),
	CONSTRAINT "ai_project_calls_cost_check" CHECK ("ai_project_calls"."cost_usd" is null or "ai_project_calls"."cost_usd" >= 0)
);
--> statement-breakpoint
ALTER TABLE "exam_attempts" ADD COLUMN "track" text DEFAULT 'python' NOT NULL;--> statement-breakpoint
ALTER TABLE "ai_project_calls" ADD CONSTRAINT "ai_project_calls_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_project_calls" ADD CONSTRAINT "ai_project_calls_attempt_id_exam_attempts_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."exam_attempts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_project_calls_attempt_idx" ON "ai_project_calls" USING btree ("attempt_id");--> statement-breakpoint
CREATE INDEX "ai_project_calls_run_idx" ON "ai_project_calls" USING btree ("run_id");--> statement-breakpoint
CREATE UNIQUE INDEX "exam_attempts_one_open_per_track_idx" ON "exam_attempts" USING btree ("user_id","track") WHERE "exam_attempts"."finished_at" is null;--> statement-breakpoint
DROP INDEX "exam_attempts_one_open_idx";--> statement-breakpoint
ALTER TABLE "exam_attempts" ADD CONSTRAINT "exam_attempts_track_check" CHECK ("exam_attempts"."track" in ('python', 'ai'));--> statement-breakpoint
-- Hand-written below this line (drizzle-kit does not manage grants or RLS). exam_attempts keeps its grants and its
-- row-level security (0004); the unique index on open attempts now holds per track, created before the old one goes, so
-- one open attempt per learner holds throughout. ai_project_calls is user-owned: the application role sees and writes
-- only the rows of the user in app.user (set by withUser), never deletes one (an account deletion cascades), and
-- updates only what settling a call writes.
GRANT SELECT, INSERT ON "ai_project_calls" TO app_rls;
--> statement-breakpoint
REVOKE UPDATE, DELETE, TRUNCATE ON "ai_project_calls" FROM app_rls;
--> statement-breakpoint
GRANT UPDATE ("status", "cost_usd", "input_tokens", "output_tokens", "settled_at") ON "ai_project_calls" TO app_rls;
--> statement-breakpoint
ALTER TABLE "ai_project_calls" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "ai_project_calls" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY owner_isolation ON "ai_project_calls"
  USING (user_id = current_setting('app.user', true))
  WITH CHECK (user_id = current_setting('app.user', true));
