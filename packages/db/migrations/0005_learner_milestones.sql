CREATE TABLE "learner_milestones" (
	"user_id" text NOT NULL,
	"key" text NOT NULL,
	"earned_at" timestamp with time zone DEFAULT now() NOT NULL,
	"seen_at" timestamp with time zone,
	CONSTRAINT "learner_milestones_user_id_key_pk" PRIMARY KEY("user_id","key")
);
--> statement-breakpoint
ALTER TABLE "learner_milestones" ADD CONSTRAINT "learner_milestones_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "learner_milestones_user_earned_idx" ON "learner_milestones" USING btree ("user_id","earned_at");--> statement-breakpoint
-- Hand-written below this line (drizzle-kit does not manage grants or RLS). User-owned: the application role sees and
-- writes only the rows of the user in app.user (set by withUser). A milestone is never deleted by the app (an account
-- deletion cascades from the owner), and only `seen_at` is ever updated (the grant is on that column).
GRANT SELECT, INSERT ON "learner_milestones" TO app_rls;
--> statement-breakpoint
-- The default privileges grant UPDATE on the whole table: take it back, then give only the one column.
REVOKE UPDATE, DELETE, TRUNCATE ON "learner_milestones" FROM app_rls;
--> statement-breakpoint
GRANT UPDATE ("seen_at") ON "learner_milestones" TO app_rls;
--> statement-breakpoint
ALTER TABLE "learner_milestones" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "learner_milestones" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY owner_isolation ON "learner_milestones"
  USING (user_id = current_setting('app.user', true))
  WITH CHECK (user_id = current_setting('app.user', true));
