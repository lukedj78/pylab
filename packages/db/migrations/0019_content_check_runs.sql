CREATE TABLE "content_check_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"release" integer NOT NULL,
	"source" text NOT NULL,
	"scope" text NOT NULL,
	"ok" boolean NOT NULL,
	"runs" integer DEFAULT 0 NOT NULL,
	"scanned" integer DEFAULT 0 NOT NULL,
	"problems" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"ran_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ran_by" text
);
--> statement-breakpoint
ALTER TABLE "content_check_runs" ADD CONSTRAINT "content_check_runs_ran_by_user_id_fk" FOREIGN KEY ("ran_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
-- Hand-written below this line: the outcome of the content checks, no row-level security (no user data). The
-- application role may add and read rows, not change or delete them.
GRANT SELECT, INSERT ON "content_check_runs" TO app_rls;
--> statement-breakpoint
REVOKE UPDATE, DELETE, TRUNCATE ON "content_check_runs" FROM app_rls;
