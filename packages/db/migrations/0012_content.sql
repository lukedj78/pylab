CREATE TABLE "content_entries" (
	"id" text NOT NULL,
	"version" integer NOT NULL,
	"type" text NOT NULL,
	"band" text,
	"status" text DEFAULT 'draft' NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"public" jsonb NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"verification" jsonb,
	"release" integer,
	CONSTRAINT "content_entries_id_version_pk" PRIMARY KEY("id","version"),
	CONSTRAINT "content_entries_type_check" CHECK ("content_entries"."type" in ('module', 'lesson', 'item', 'exam_item', 'exam_form', 'placement_item', 'objective', 'mistake')),
	CONSTRAINT "content_entries_band_check" CHECK ("content_entries"."band" is null or "content_entries"."band" in ('P1', 'P2', 'P3', 'P4', 'P5')),
	CONSTRAINT "content_entries_status_check" CHECK ("content_entries"."status" in ('draft', 'published', 'retired')),
	CONSTRAINT "content_entries_version_check" CHECK ("content_entries"."version" >= 1),
	CONSTRAINT "content_entries_release_check" CHECK (("content_entries"."status" = 'draft') = ("content_entries"."release" is null)),
	CONSTRAINT "content_entries_public_check" CHECK (jsonb_typeof("content_entries"."public") = 'object')
);
--> statement-breakpoint
CREATE TABLE "content_keys" (
	"entry_id" text NOT NULL,
	"version" integer NOT NULL,
	"secret" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "content_keys_entry_id_version_pk" PRIMARY KEY("entry_id","version"),
	CONSTRAINT "content_keys_secret_check" CHECK (jsonb_typeof("content_keys"."secret") = 'object')
);
--> statement-breakpoint
CREATE TABLE "content_releases" (
	"number" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "content_releases_number_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"published_by" text NOT NULL,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL,
	"note" text
);
--> statement-breakpoint
ALTER TABLE "exam_attempts" ADD COLUMN "form_content_version" integer;--> statement-breakpoint
ALTER TABLE "exam_responses" ADD COLUMN "item_version" integer;--> statement-breakpoint
ALTER TABLE "code_submissions" ADD COLUMN "item_version" integer;--> statement-breakpoint
ALTER TABLE "content_entries" ADD CONSTRAINT "content_entries_release_content_releases_number_fk" FOREIGN KEY ("release") REFERENCES "public"."content_releases"("number") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_keys" ADD CONSTRAINT "content_keys_entry_id_version_content_entries_id_version_fk" FOREIGN KEY ("entry_id","version") REFERENCES "public"."content_entries"("id","version") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "content_entries_one_published_idx" ON "content_entries" USING btree ("id") WHERE "content_entries"."status" = 'published';--> statement-breakpoint
CREATE INDEX "content_entries_status_type_idx" ON "content_entries" USING btree ("status","type");--> statement-breakpoint
-- Hand-written below this line (drizzle-kit does not manage grants, roles or triggers).
-- The curriculum moves out of the repository (issue #206). No user id, so no row-level security: what a learner may
-- see is decided by the split into two tables, not by rows. The application role (withUser, every learner request)
-- may read the public part and the release numbers and change nothing; on the secret part it has no privilege at all.
-- The default privileges of 0000 gave it everything: take it all back, then give only SELECT.
REVOKE ALL ON "content_entries", "content_releases", "content_keys" FROM app_rls;
--> statement-breakpoint
REVOKE ALL ON SEQUENCE "content_releases_number_seq" FROM app_rls;
--> statement-breakpoint
GRANT SELECT ON "content_entries", "content_releases" TO app_rls;
--> statement-breakpoint
-- The role that may read the secret part: grading, the tutor and the author console switch to it for one transaction
-- (withContentKeys, src/client.ts), like withUser switches to app_rls. It can read the three content tables and
-- nothing else: no default privileges, so no learner data.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'content_reader') THEN
    CREATE ROLE content_reader NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
  END IF;
END $$;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO content_reader;
--> statement-breakpoint
GRANT SELECT ON "content_entries", "content_releases", "content_keys" TO content_reader;
--> statement-breakpoint
-- The owner (who runs migrations, and DATABASE_URL on Vercel) may switch to content_reader and gains nothing from it
-- by default, as for app_rls in 0001. app_rls is not a member, so code that runs as app_rls inside withUser reads no
-- key. As with app_rls, this is a guard on the application's code paths, not on injected SQL: Postgres checks SET ROLE
-- against the login, and a login that may switch to content_reader (or RESET ROLE to the owner) can do so anywhere.
DO $$
BEGIN
  IF current_setting('server_version_num')::int >= 160000 THEN
    EXECUTE 'GRANT content_reader TO CURRENT_USER WITH INHERIT FALSE, SET TRUE';
  ELSIF NOT pg_has_role(current_user, 'content_reader', 'MEMBER') THEN
    EXECUTE 'GRANT content_reader TO CURRENT_USER';
  END IF;
END $$;
--> statement-breakpoint
-- A published or retired version never changes: a correction is a new version, so an exam attempt or a submission
-- that stored the version keeps pointing at what the learner saw. The only change allowed is published → retired
-- (and the checker's report in `verification`). Only drafts can be deleted.
CREATE FUNCTION content_entries_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status <> 'draft' THEN
      RAISE EXCEPTION 'content % version % is %: only a draft can be deleted', OLD.id, OLD.version, OLD.status
        USING ERRCODE = 'integrity_constraint_violation';
    END IF;
    RETURN OLD;
  END IF;
  IF OLD.status = 'draft' THEN
    RETURN NEW;
  END IF;
  IF (NEW.id, NEW.version, NEW.type, NEW.band, NEW.position, NEW.public, NEW.created_by, NEW.created_at, NEW.release)
       IS NOT DISTINCT FROM
     (OLD.id, OLD.version, OLD.type, OLD.band, OLD.position, OLD.public, OLD.created_by, OLD.created_at, OLD.release)
     AND (NEW.status = OLD.status OR (OLD.status = 'published' AND NEW.status = 'retired')) THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'content % version % is %: publish a new version instead of changing it', OLD.id, OLD.version, OLD.status
    USING ERRCODE = 'integrity_constraint_violation';
END $$;
--> statement-breakpoint
CREATE TRIGGER content_entries_immutable BEFORE UPDATE OR DELETE ON "content_entries"
  FOR EACH ROW EXECUTE FUNCTION content_entries_immutable();
--> statement-breakpoint
-- The secret part follows its entry: it can be written, changed or deleted only while the entry is a draft. (When a
-- draft is deleted its key goes with it: the entry is no longer found, which is allowed.)
CREATE FUNCTION content_keys_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  locked text;
BEGIN
  SELECT e.id || ' version ' || e.version || ' is ' || e.status INTO locked
    FROM content_entries e
   WHERE e.status <> 'draft'
     AND ((TG_OP <> 'INSERT' AND e.id = OLD.entry_id AND e.version = OLD.version)
       OR (TG_OP <> 'DELETE' AND e.id = NEW.entry_id AND e.version = NEW.version))
   LIMIT 1;
  IF locked IS NOT NULL THEN
    RAISE EXCEPTION 'content %: its key can no longer change', locked USING ERRCODE = 'integrity_constraint_violation';
  END IF;
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER content_keys_immutable BEFORE INSERT OR UPDATE OR DELETE ON "content_keys"
  FOR EACH ROW EXECUTE FUNCTION content_keys_immutable();
