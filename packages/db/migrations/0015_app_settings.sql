CREATE TABLE "app_settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" text
);
--> statement-breakpoint
ALTER TABLE "app_settings" ADD CONSTRAINT "app_settings_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
-- Hand-written below this line: admin settings, no row-level security (no user data, written by the admin page under its
-- permission, with each change recorded in admin_audit). The application role may add, read and update rows, not delete.
GRANT SELECT, INSERT, UPDATE ON "app_settings" TO app_rls;
--> statement-breakpoint
REVOKE DELETE, TRUNCATE ON "app_settings" FROM app_rls;
