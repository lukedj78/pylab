CREATE TABLE "author_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"token_hash" text NOT NULL,
	"prefix" text NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"revoked_by" text
);
--> statement-breakpoint
ALTER TABLE "author_keys" ADD CONSTRAINT "author_keys_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "author_keys" ADD CONSTRAINT "author_keys_revoked_by_user_id_fk" FOREIGN KEY ("revoked_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "author_keys_token_hash_idx" ON "author_keys" USING btree ("token_hash");--> statement-breakpoint
-- Hand-written below this line (drizzle-kit does not manage grants, roles or row-level security).
-- The author API keys (#8): written by the admin pages, read on every author API request. As for signup_invite, the
-- application role may add, read and change a key (revoke it, note its last use) but never delete one: a revoked key
-- stays on record. Only a hash of each token is stored.
REVOKE DELETE, TRUNCATE ON "author_keys" FROM app_rls;
--> statement-breakpoint
-- The role that writes drafts (#8): the author API (a key) and the author console switch to it for one transaction
-- (withContentAuthor, src/client.ts), naming the author in app.author. It can read the curriculum, write its own drafts
-- and their secret part, and nothing else: no other table, no publish, no release, no verification report. Published
-- exam and placement entries (public and secret part) are out of its sight, so a key cannot read an exam's answers.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'content_author') THEN
    CREATE ROLE content_author NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
  END IF;
END $$;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO content_author;
--> statement-breakpoint
GRANT SELECT ON "content_entries", "content_releases", "content_keys" TO content_author;
--> statement-breakpoint
-- A new row names every column (an ORM writes DEFAULT for the ones left out), so INSERT is on the table and the policy
-- below holds status, release and the checks' report to their defaults. UPDATE is column by column: never status,
-- release, verification or created_at, which only the publish and the checks write.
GRANT INSERT ON "content_entries" TO content_author;
--> statement-breakpoint
GRANT UPDATE ("type", "band", "position", "public", "updated_at") ON "content_entries" TO content_author;
--> statement-breakpoint
GRANT DELETE ON "content_entries" TO content_author;
--> statement-breakpoint
GRANT INSERT, UPDATE ("secret"), DELETE ON "content_keys" TO content_author;
--> statement-breakpoint
-- The owner (DATABASE_URL on Vercel) may switch to content_author and gains nothing from it, as for content_reader.
DO $$
BEGIN
  IF current_setting('server_version_num')::int >= 160000 THEN
    EXECUTE 'GRANT content_author TO CURRENT_USER WITH INHERIT FALSE, SET TRUE';
  ELSIF NOT pg_has_role(current_user, 'content_author', 'MEMBER') THEN
    EXECUTE 'GRANT content_author TO CURRENT_USER';
  END IF;
END $$;
--> statement-breakpoint
-- The role that publishes (#8): a transaction switches to it (withContentPublisher) to turn drafts into a release,
-- store a check's report on a draft, or delete a draft. Least privilege for the one write the admin makes to the
-- curriculum, and it works on any connection that may switch to it (the owner on Vercel; PGlite's one session in the
-- end-to-end tests, which runs as app_rls otherwise). It changes only the columns a publish and a check write; the
-- triggers of 0012 still refuse any change to a published or retired version. LOCK ... IN EXCLUSIVE MODE (one publish at a
-- time) needs UPDATE on content_releases.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'content_publisher') THEN
    CREATE ROLE content_publisher NOLOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
  END IF;
END $$;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO content_publisher;
--> statement-breakpoint
GRANT SELECT, DELETE, UPDATE ("status", "release", "verification", "updated_at") ON "content_entries" TO content_publisher;
--> statement-breakpoint
GRANT SELECT ON "content_keys" TO content_publisher;
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE ON "content_releases" TO content_publisher;
--> statement-breakpoint
GRANT USAGE ON SEQUENCE "content_releases_number_seq" TO content_publisher;
--> statement-breakpoint
DO $$
BEGIN
  IF current_setting('server_version_num')::int >= 160000 THEN
    EXECUTE 'GRANT content_publisher TO CURRENT_USER WITH INHERIT FALSE, SET TRUE';
  ELSIF NOT pg_has_role(current_user, 'content_publisher', 'MEMBER') THEN
    EXECUTE 'GRANT content_publisher TO CURRENT_USER';
  END IF;
END $$;
--> statement-breakpoint
-- Row-level security on the curriculum, not forced: the owner (the import, the publish, the checks) is not bound by it.
-- The readers that were there before keep reading everything; content_author sees and writes only what is said below.
ALTER TABLE "content_entries" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "content_keys" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY readers ON "content_entries" FOR SELECT TO app_rls, content_reader USING (true);
--> statement-breakpoint
CREATE POLICY readers ON "content_keys" FOR SELECT TO content_reader, content_publisher USING (true);
--> statement-breakpoint
CREATE POLICY publisher ON "content_entries" FOR ALL TO content_publisher USING (true) WITH CHECK (true);
--> statement-breakpoint
-- Whether content_author may see an entry: everything but the exam and placement banks, and of those only its own drafts.
CREATE FUNCTION content_author_sees(entry_type text, entry_status text, entry_created_by text) RETURNS boolean
  LANGUAGE sql STABLE AS $$
  SELECT entry_type NOT IN ('exam_item', 'exam_form', 'placement_item')
      OR (entry_status = 'draft' AND entry_created_by = current_setting('app.author', true))
$$;
--> statement-breakpoint
-- Whether a version is a draft of the author in app.author: the only rows content_author may write.
CREATE FUNCTION content_author_owns(entry_status text, entry_created_by text) RETURNS boolean
  LANGUAGE sql STABLE AS $$
  SELECT entry_status = 'draft' AND entry_created_by = current_setting('app.author', true)
$$;
--> statement-breakpoint
CREATE POLICY author_reads ON "content_entries" FOR SELECT TO content_author
  USING (content_author_sees(type, status, created_by));
--> statement-breakpoint
CREATE POLICY author_adds ON "content_entries" FOR INSERT TO content_author
  WITH CHECK (content_author_owns(status, created_by) AND release IS NULL AND verification IS NULL);
--> statement-breakpoint
CREATE POLICY author_changes ON "content_entries" FOR UPDATE TO content_author
  USING (content_author_owns(status, created_by))
  WITH CHECK (content_author_owns(status, created_by));
--> statement-breakpoint
CREATE POLICY author_deletes ON "content_entries" FOR DELETE TO content_author
  USING (content_author_owns(status, created_by));
--> statement-breakpoint
-- The secret part goes with its entry: readable when the entry is, writable when the entry is the author's draft. The
-- lookup runs under content_entries' own policies, so an entry content_author cannot see is never found.
CREATE POLICY author_reads ON "content_keys" FOR SELECT TO content_author
  USING (EXISTS (
    SELECT 1 FROM "content_entries" e
     WHERE e.id = "content_keys".entry_id AND e.version = "content_keys".version
       AND content_author_sees(e.type, e.status, e.created_by)));
--> statement-breakpoint
CREATE POLICY author_writes ON "content_keys" FOR ALL TO content_author
  USING (EXISTS (
    SELECT 1 FROM "content_entries" e
     WHERE e.id = "content_keys".entry_id AND e.version = "content_keys".version
       AND content_author_owns(e.status, e.created_by)))
  WITH CHECK (EXISTS (
    SELECT 1 FROM "content_entries" e
     WHERE e.id = "content_keys".entry_id AND e.version = "content_keys".version
       AND content_author_owns(e.status, e.created_by)));
