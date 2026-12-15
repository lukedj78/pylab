CREATE TABLE "exam_rubric_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"attempt_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"run" integer NOT NULL,
	"try" integer NOT NULL,
	"rules_version" text NOT NULL,
	"outcome" text NOT NULL,
	"criteria" jsonb,
	"problems" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "exam_rubric_runs_attempt_run_try_unique" UNIQUE("attempt_id","run","try"),
	CONSTRAINT "exam_rubric_runs_run_check" CHECK ("exam_rubric_runs"."run" between 1 and 3),
	CONSTRAINT "exam_rubric_runs_try_check" CHECK ("exam_rubric_runs"."try" between 1 and 2),
	CONSTRAINT "exam_rubric_runs_outcome_check" CHECK ("exam_rubric_runs"."outcome" in ('met', 'not_met', 'invalid')),
	CONSTRAINT "exam_rubric_runs_shape_check" CHECK (("exam_rubric_runs"."outcome" = 'invalid') = ("exam_rubric_runs"."criteria" is null) and ("exam_rubric_runs"."outcome" = 'invalid') = ("exam_rubric_runs"."problems" is not null))
);
--> statement-breakpoint
ALTER TABLE "exam_rubric_runs" ADD CONSTRAINT "exam_rubric_runs_attempt_id_exam_attempts_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."exam_attempts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_rubric_runs" ADD CONSTRAINT "exam_rubric_runs_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "exam_rubric_runs_user_idx" ON "exam_rubric_runs" USING btree ("user_id");--> statement-breakpoint
-- Hand-written below this line (drizzle-kit does not manage grants or RLS). User-owned: the application role sees and
-- writes only the rows of the user in app.user (set by withUser). Append-only, like the exam's responses: a run once
-- stored is what the attempt was graded on.
GRANT SELECT, INSERT, DELETE ON "exam_rubric_runs" TO app_rls;
--> statement-breakpoint
REVOKE UPDATE, TRUNCATE ON "exam_rubric_runs" FROM app_rls;
--> statement-breakpoint
ALTER TABLE "exam_rubric_runs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "exam_rubric_runs" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY owner_isolation ON "exam_rubric_runs"
  USING (user_id = current_setting('app.user', true))
  WITH CHECK (user_id = current_setting('app.user', true));
