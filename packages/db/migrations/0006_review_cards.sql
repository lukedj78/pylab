CREATE TABLE "review_cards" (
	"user_id" text NOT NULL,
	"lesson_id" text NOT NULL,
	"fsrs_state" smallint DEFAULT 0 NOT NULL,
	"stability" double precision DEFAULT 0 NOT NULL,
	"difficulty" double precision DEFAULT 0 NOT NULL,
	"due_at" timestamp with time zone NOT NULL,
	"last_review_at" timestamp with time zone,
	"reps" integer DEFAULT 0 NOT NULL,
	"lapses" integer DEFAULT 0 NOT NULL,
	"scheduled_days" integer DEFAULT 0 NOT NULL,
	"learning_step" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "review_cards_user_id_lesson_id_pk" PRIMARY KEY("user_id","lesson_id"),
	CONSTRAINT "review_cards_fsrs_state_check" CHECK ("review_cards"."fsrs_state" between 0 and 3),
	CONSTRAINT "review_cards_counts_check" CHECK ("review_cards"."reps" >= 0 and "review_cards"."lapses" >= 0)
);
--> statement-breakpoint
CREATE TABLE "review_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"lesson_id" text NOT NULL,
	"item_id" text NOT NULL,
	"reviewed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"grade" text NOT NULL,
	"correct" boolean NOT NULL,
	"response_ms" integer NOT NULL,
	"state_before" smallint NOT NULL,
	"elapsed_days" integer NOT NULL,
	"stability_before" double precision NOT NULL,
	"stability_after" double precision NOT NULL,
	"difficulty_after" double precision NOT NULL,
	"scheduled_days" integer NOT NULL,
	CONSTRAINT "review_logs_grade_check" CHECK ("review_logs"."grade" in ('again', 'hard', 'good', 'easy')),
	CONSTRAINT "review_logs_response_ms_check" CHECK ("review_logs"."response_ms" >= 0)
);
--> statement-breakpoint
ALTER TABLE "review_cards" ADD CONSTRAINT "review_cards_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_logs" ADD CONSTRAINT "review_logs_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_logs" ADD CONSTRAINT "review_logs_card_fk" FOREIGN KEY ("user_id","lesson_id") REFERENCES "public"."review_cards"("user_id","lesson_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "review_cards_user_due_idx" ON "review_cards" USING btree ("user_id","due_at");--> statement-breakpoint
CREATE INDEX "review_logs_user_reviewed_idx" ON "review_logs" USING btree ("user_id","reviewed_at");--> statement-breakpoint
-- Hand-written below this line (drizzle-kit does not manage grants or RLS). Both tables are user-owned: the
-- application role sees and writes only the rows of the user in app.user (set by withUser). The app never deletes a
-- card (an account deletion cascades from the owner), and the log is append-only.
GRANT SELECT, INSERT, UPDATE ON "review_cards" TO app_rls;
--> statement-breakpoint
REVOKE DELETE, TRUNCATE ON "review_cards" FROM app_rls;
--> statement-breakpoint
ALTER TABLE "review_cards" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "review_cards" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY owner_isolation ON "review_cards"
  USING (user_id = current_setting('app.user', true))
  WITH CHECK (user_id = current_setting('app.user', true));
--> statement-breakpoint
GRANT SELECT, INSERT ON "review_logs" TO app_rls;
--> statement-breakpoint
REVOKE UPDATE, DELETE, TRUNCATE ON "review_logs" FROM app_rls;
--> statement-breakpoint
ALTER TABLE "review_logs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "review_logs" FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY owner_isolation ON "review_logs"
  USING (user_id = current_setting('app.user', true))
  WITH CHECK (user_id = current_setting('app.user', true));
