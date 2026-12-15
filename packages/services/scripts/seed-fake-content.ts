// Seeds the fake curriculum (@pylab/curriculum/testing) as release 1, for the end-to-end database: the e2e server
// (packages/db/scripts/e2e-server.ts, E2E_CONTENT_SEED) calls the default export once the migrations are in, on the
// owner role, before it switches to the application role. Never for a real database: the content is invented.
import { fakeContent } from "@pylab/curriculum/testing";
import type { Db } from "@pylab/db";
import { importContent } from "../src/content-import.ts";

export default async function seedFakeContent(db: Db): Promise<void> {
  const outcome = await importContent(db, fakeContent(), {
    publishedBy: "e2e-seed",
    note: "Fake curriculum for tests",
  });
  console.log(`e2e content: ${outcome.action}${"release" in outcome ? ` (release ${outcome.release})` : ""}`);
}
