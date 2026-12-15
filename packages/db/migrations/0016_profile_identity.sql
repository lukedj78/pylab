ALTER TABLE "user" ADD COLUMN "username" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "avatar" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "profile_completed_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "user_username_lower_idx" ON "user" USING btree (lower("username"));
--> statement-breakpoint
-- Hand-written below this line: accounts that exist before "Your profile" (K1) do not see the step (it is for a first
-- sign-in); they keep their name, have no username until they pick one in Account, and show the initials.
UPDATE "user" SET "profile_completed_at" = "created_at" WHERE "profile_completed_at" IS NULL;
