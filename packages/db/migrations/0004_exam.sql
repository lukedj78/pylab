CREATE TABLE "exam_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"band" text NOT NULL,
	"version" integer NOT NULL,
	"rules_version" text NOT NULL,
	"carried" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"promoted" boolean,
	"passed_now" jsonb,
	"verdict" jsonb,
	CONSTRAINT "exam_attempts_band_check" CHECK ("exam_attempts"."band" in ('P1', 'P2', 'P3', 'P4', 'P5')),
	CONSTRAINT "exam_attempts_version_check" CHECK ("exam_attempts"."version" between 1 and 9),
	CONSTRAINT "exam_attempts_finished_check" CHECK (("exam_attempts"."finished_at" is null) = ("exam_attempts"."promoted" is null) and ("exam_attempts"."finished_at" is null) = ("exam_attempts"."passed_now" is null))
);
--> statement-breakpoint
CREATE TABLE "exam_responses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"attempt_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"skill" text NOT NULL,
	"item_id" text NOT NULL,
	"choice" integer,
	"correct" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "exam_responses_attempt_item_unique" UNIQUE("attempt_id","item_id"),
	CONSTRAINT "exam_responses_skill_check" CHECK ("exam_responses"."skill" in ('read_code', 'write_code', 'debug', 'concepts')),
	CONSTRAINT "exam_responses_choice_check" CHECK ("exam_responses"."choice" is null or "exam_responses"."choice" between 0 and 3)
);
--> statement-breakpoint
ALTER TABLE "user_profiles" ADD COLUMN "earned_band" text;--> statement-breakpoint
ALTER TABLE "exam_attempts" ADD CONSTRAINT "exam_attempts_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_responses" ADD CONSTRAINT "exam_responses_attempt_id_exam_attempts_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."exam_attempts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "exam_responses" ADD CONSTRAINT "exam_responses_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "exam_attempts_user_started_idx" ON "exam_attempts" USING btree ("user_id","started_at");--> statement-breakpoint
CREATE UNIQUE INDEX "exam_attempts_one_open_idx" ON "exam_attempts" USING btree ("user_id") WHERE "exam_attempts"."finished_at" is null;--> statement-breakpoint
CREATE INDEX "exam_responses_user_idx" ON "exam_responses" USING btree ("user_id");--> statement-breakpoint
ALTER TABLE "user_profiles" ADD CONSTRAINT "user_profiles_earned_band_check" CHECK ("user_profiles"."earned_band" in ('P1', 'P2', 'P3', 'P4', 'P5'));--> statement-breakpoint
-- Hand-written below this line (drizzle-kit does not manage grants or RLS). Both tables are user-owned: the
-- application role sees and writes only the rows of the user in app.user (set by withUser). Responses are append-only.
GRANT SELECT, INSERT, UPDATE, DELETE ON "exam_attempts" TO app_rls;
--> statement-breakpoint
ALTER TABLE "exam_attempts" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "exam_attempts" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY owner_isolation ON "exam_attempts"
  USING (user_id = current_setting('app.user', true))
  WITH CHECK (user_id = current_setting('app.user', true));
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON "exam_responses" TO app_rls;
--> statement-breakpoint
REVOKE UPDATE, TRUNCATE ON "exam_responses" FROM app_rls;
--> statement-breakpoint
ALTER TABLE "exam_responses" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "exam_responses" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY owner_isolation ON "exam_responses"
  USING (user_id = current_setting('app.user', true))
  WITH CHECK (user_id = current_setting('app.user', true));
