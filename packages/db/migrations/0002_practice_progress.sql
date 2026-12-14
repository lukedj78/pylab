CREATE TABLE "item_answers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"item_id" text NOT NULL,
	"context" text NOT NULL,
	"choice" integer NOT NULL,
	"correct" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "item_answers_context_check" CHECK ("item_answers"."context" in ('practice', 'placement', 'exam')),
	CONSTRAINT "item_answers_choice_check" CHECK ("item_answers"."choice" between 0 and 3)
);
--> statement-breakpoint
CREATE TABLE "lesson_progress" (
	"user_id" text NOT NULL,
	"lesson_id" text NOT NULL,
	"step" integer DEFAULT 0 NOT NULL,
	"solution_shown" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"hints" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "lesson_progress_user_id_lesson_id_pk" PRIMARY KEY("user_id","lesson_id"),
	CONSTRAINT "lesson_progress_step_check" CHECK ("lesson_progress"."step" >= 0)
);
--> statement-breakpoint
ALTER TABLE "item_answers" ADD CONSTRAINT "item_answers_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_progress" ADD CONSTRAINT "lesson_progress_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "item_answers_user_created_idx" ON "item_answers" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "item_answers_user_item_idx" ON "item_answers" USING btree ("user_id","item_id");--> statement-breakpoint
CREATE INDEX "lesson_progress_user_completed_idx" ON "lesson_progress" USING btree ("user_id","completed_at");--> statement-breakpoint
-- Hand-written below this line (drizzle-kit does not manage grants or RLS). Both tables are user-owned: the
-- application role sees and writes only the rows of the user in app.user (set by withUser). Answers are append-only.
GRANT SELECT, INSERT, UPDATE, DELETE ON "lesson_progress" TO app_rls;
--> statement-breakpoint
ALTER TABLE "lesson_progress" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "lesson_progress" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY owner_isolation ON "lesson_progress"
  USING (user_id = current_setting('app.user', true))
  WITH CHECK (user_id = current_setting('app.user', true));
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON "item_answers" TO app_rls;
--> statement-breakpoint
REVOKE UPDATE, TRUNCATE ON "item_answers" FROM app_rls;
--> statement-breakpoint
ALTER TABLE "item_answers" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "item_answers" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY owner_isolation ON "item_answers"
  USING (user_id = current_setting('app.user', true))
  WITH CHECK (user_id = current_setting('app.user', true));
