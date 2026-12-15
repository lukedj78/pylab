CREATE TABLE "track_progress" (
	"user_id" text NOT NULL,
	"track" text NOT NULL,
	"intro_seen_at" timestamp with time zone,
	"opened_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "track_progress_user_id_track_pk" PRIMARY KEY("user_id","track"),
	CONSTRAINT "track_progress_track_check" CHECK ("track_progress"."track" in ('ai'))
);
--> statement-breakpoint
ALTER TABLE "track_progress" ADD CONSTRAINT "track_progress_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Hand-written below this line (drizzle-kit does not manage grants or RLS). User-owned: the application role sees and
-- writes only the rows of the user in app.user (set by withUser). A row is never deleted by the app (an account
-- deletion cascades from the owner), and only the two moments are ever updated (the grant is on those columns).
GRANT SELECT, INSERT ON "track_progress" TO app_rls;
--> statement-breakpoint
-- The default privileges grant UPDATE on the whole table: take it back, then give only the two columns.
REVOKE UPDATE, DELETE, TRUNCATE ON "track_progress" FROM app_rls;
--> statement-breakpoint
GRANT UPDATE ("intro_seen_at", "opened_at") ON "track_progress" TO app_rls;
--> statement-breakpoint
ALTER TABLE "track_progress" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "track_progress" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY owner_isolation ON "track_progress"
  USING (user_id = current_setting('app.user', true))
  WITH CHECK (user_id = current_setting('app.user', true));
