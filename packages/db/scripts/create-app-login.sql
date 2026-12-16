-- Optional since migration 0001: withUser switches to app_rls on any connection, the owner's included. A login role
-- of its own is still possible. Run as the OWNER, once per environment (and again to rotate the password):
--   APP_DB_PASSWORD=… psql -X "$DATABASE_URL_UNPOOLED" -v ON_ERROR_STOP=1 -f packages/db/scripts/create-app-login.sql
-- The password comes from the environment (\getenv), never from the command line, chat or git.
-- Then the app's DATABASE_URL uses app_user, so row-level security applies to it.
\getenv pw APP_DB_PASSWORD
\if :{?pw}
SELECT format('CREATE ROLE app_user LOGIN IN ROLE app_rls PASSWORD %L', :'pw')
  WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'app_user') \gexec
SELECT format('ALTER ROLE app_user PASSWORD %L', :'pw') \gexec
-- Since migration 0012: grading reads the secret part of the curriculum as content_reader (withContentKeys), so the
-- login may switch to it, as the owner may, and inherits nothing from it (Postgres 16 or later, as on Neon).
SELECT 'GRANT content_reader TO app_user WITH INHERIT FALSE, SET TRUE'
  WHERE EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'content_reader') \gexec
-- Since migration 0018: drafts are written as content_author (withContentAuthor) and published as content_publisher
-- (withContentPublisher), the same way.
SELECT 'GRANT content_author TO app_user WITH INHERIT FALSE, SET TRUE'
  WHERE EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'content_author') \gexec
SELECT 'GRANT content_publisher TO app_user WITH INHERIT FALSE, SET TRUE'
  WHERE EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'content_publisher') \gexec
\else
\echo 'APP_DB_PASSWORD is not set'
\quit
\endif
