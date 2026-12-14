// Minimal development seed: one user with a profile. Idempotent: run it again and nothing changes.
//   pnpm --filter @pylab/db db:seed   (after db:migrate; reads DATABASE_URL)
// Never run against production: the user has no account row, so nobody can sign in as them.
import { createDb, profileRepository, schema } from "../src/index.ts";

const DEV_USER = { id: "dev-user", name: "Dev Learner", email: "dev@pylab.local", emailVerified: true };

const db = createDb();
try {
  await db.insert(schema.user).values(DEV_USER).onConflictDoNothing({ target: schema.user.id });
  const profile = await profileRepository.upsert(db, DEV_USER.id, {
    overallBand: "P2",
    currentPath: "P2_P3",
    preferredSessionMinutes: 15,
  });
  console.log(`seeded ${DEV_USER.email} with overall band ${profile.overallBand}`);
} finally {
  await db.$client.end();
}
