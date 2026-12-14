CREATE TABLE "placement_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"suspended" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "placement_responses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"attempt_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"position" integer NOT NULL,
	"skill" text NOT NULL,
	"item_id" text NOT NULL,
	"choice" integer,
	"correct" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "placement_responses_attempt_item_unique" UNIQUE("attempt_id","item_id"),
	CONSTRAINT "placement_responses_attempt_position_unique" UNIQUE("attempt_id","position"),
	CONSTRAINT "placement_responses_skill_check" CHECK ("placement_responses"."skill" in ('concepts', 'read_code', 'debug', 'write_code')),
	CONSTRAINT "placement_responses_choice_check" CHECK ("placement_responses"."choice" is null or "placement_responses"."choice" between 0 and 3),
	CONSTRAINT "placement_responses_position_check" CHECK ("placement_responses"."position" >= 0)
);
--> statement-breakpoint
ALTER TABLE "placement_attempts" ADD CONSTRAINT "placement_attempts_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "placement_responses" ADD CONSTRAINT "placement_responses_attempt_id_placement_attempts_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."placement_attempts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "placement_responses" ADD CONSTRAINT "placement_responses_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "placement_attempts_user_started_idx" ON "placement_attempts" USING btree ("user_id","started_at");--> statement-breakpoint
CREATE UNIQUE INDEX "placement_attempts_one_open_idx" ON "placement_attempts" USING btree ("user_id") WHERE "placement_attempts"."finished_at" is null;--> statement-breakpoint
CREATE INDEX "placement_responses_user_idx" ON "placement_responses" USING btree ("user_id");--> statement-breakpoint
-- Hand-written below this line (drizzle-kit does not manage grants or RLS). Both tables are user-owned: the
-- application role sees and writes only the rows of the user in app.user (set by withUser). Responses are append-only.
GRANT SELECT, INSERT, UPDATE, DELETE ON "placement_attempts" TO app_rls;
--> statement-breakpoint
ALTER TABLE "placement_attempts" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "placement_attempts" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY owner_isolation ON "placement_attempts"
  USING (user_id = current_setting('app.user', true))
  WITH CHECK (user_id = current_setting('app.user', true));
--> statement-breakpoint
GRANT SELECT, INSERT, DELETE ON "placement_responses" TO app_rls;
--> statement-breakpoint
REVOKE UPDATE, TRUNCATE ON "placement_responses" FROM app_rls;
--> statement-breakpoint
ALTER TABLE "placement_responses" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "placement_responses" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY owner_isolation ON "placement_responses"
  USING (user_id = current_setting('app.user', true))
  WITH CHECK (user_id = current_setting('app.user', true));
