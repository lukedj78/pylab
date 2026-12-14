# PyLab

Guided Python learning: an adaptive placement test on a five-band scale (P1–P5), short daily sessions, code checked by
real tests in a sandbox, a tutor that hints without giving the answer, and level-up exams with fixed rules. Built with
the dev-flow workflow: project state lives in `.workflow/` (PROJECT.md, PRD.md). The architecture comes from Fluently.

## Development

Node 24 and pnpm (version pinned in `package.json#packageManager`, via corepack).

```bash
pnpm install
pnpm dev            # apps/web on http://localhost:3000 (/en, /it)
pnpm lint           # Biome + package boundaries (boundaries.json)
pnpm typecheck
pnpm test
pnpm test:coverage  # every package in one Vitest run; floors in vitest.config.ts
pnpm build
pnpm --filter @pylab/web e2e   # Playwright on the build, with a throwaway Postgres (PGlite)
```

Database: `pnpm --filter @pylab/db db:status` (pending migrations, RLS check), then `db:migrate`, always before
promoting the code that uses them. Migrations are additive only. `db:seed` only in development. In production a Vercel
build runs both before `next build` (`apps/web/scripts/migrate-on-deploy.mjs`) and fails if either does.

## Layout

One Next.js 16 app (`apps/web`) and domain packages under `packages/*`. Who may depend on whom is declared in
`boundaries.json` and enforced by `scripts/check_boundaries.py` on every `pnpm lint` and in CI.

| Package | What it does |
| --- | --- |
| `contracts` | Shared Zod schemas: the P1–P5 scale, skills, item kinds, agent authority, product events |
| `config` | Shared tsconfig and Biome, environment variables validated with Zod |
| `db` | Drizzle schema and migrations (Neon EU), repositories scoped to the owner with `withUser` (RLS) |
| `auth` | Better Auth without passwords: passkey and email code, admin plugin, invite-only sign-up |
| `email-templates` | The sign-in email (React Email), English and Italian |
| `agent-kit` | Model router, AI calls with explicit effort, spend ledger and monthly budget |
| `billing`, `payments-mock` | Plans and entitlement behind a port. Hidden in beta: every invited account is entitled for free |
| `services` | The only domain door for pages, jobs and agents |
| `sandbox`, `curriculum` | Declared in `boundaries.json`; built in their own PRs |

## Beta

Invite-only (`SIGNUP_MODE` unset): only `ADMIN_EMAILS` and invitees may open an account. `ACCESS_MODE` unset means
beta: everyone signed in has full access, and no price, plan or checkout appears anywhere.
