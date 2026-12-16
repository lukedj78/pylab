// The curriculum in the database (issues #207, #210). Reads DATABASE_URL (the owner connection: it writes content).
//   node --experimental-strip-types scripts/content.ts import <file.json> [--dry-run] [--republish]   write a content file as a release
//   node --experimental-strip-types scripts/content.ts compare <file.json>                            prove the published release equals the file
//   node --experimental-strip-types scripts/content.ts export <file.json>                             write the published release to a file
// The content file holds solutions, hidden tests and exam answers: it never goes into the repository (docs/content.md).
// `compare` exits 1 on any difference. `import` runs the content checks (#7) first and exits 1, writing nothing, when
// any fails: the output names ids and checks only.

import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ContentData } from "@pylab/curriculum";
import { createDb } from "@pylab/db";
import { compareWithDatabase, exportFromDatabase, importContent } from "../src/content-import.ts";
import { trustedRunner } from "../src/sandbox.ts";

const USAGE =
  "usage: content.ts import <file.json> [--dry-run] [--republish] | content.ts compare <file.json> | content.ts export <file.json>";

const [command, given, ...flags] = process.argv.slice(2);
if (!command || !["import", "compare", "export"].includes(command) || !given || given.startsWith("--")) {
  console.error(USAGE);
  process.exit(2);
}
// A relative path is read from where the command was typed (pnpm --filter runs the script inside packages/services).
const file = resolve(process.env.INIT_CWD ?? process.cwd(), given);

const readContent = (path: string): ContentData => JSON.parse(readFileSync(path, "utf8")) as ContentData;

const db = createDb();
try {
  if (command === "import") {
    const outcome = await importContent(db, readContent(file), {
      publishedBy: process.env.CONTENT_PUBLISHED_BY ?? "import",
      dryRun: flags.includes("--dry-run"),
      republish: flags.includes("--republish"),
      // The content checks (#7) on the release this would write, with python3 on this machine: refused on any problem.
      check: trustedRunner(),
    });
    console.log(JSON.stringify(outcome, null, 2));
    if (outcome.action === "differs" || outcome.action === "refused") process.exitCode = 1;
  } else if (command === "compare") {
    const result = await compareWithDatabase(db, readContent(file));
    for (const [name, { published, repository }] of Object.entries(result.counts)) {
      console.log(
        `${name.padEnd(16)} database ${String(published).padStart(4)}  file ${String(repository).padStart(4)}`,
      );
    }
    for (const line of result.differences.slice(0, 50)) console.log(`DIFFERENT  ${line}`);
    console.log(
      result.equal
        ? `release ${result.release}: identical to ${file}, entry by entry`
        : `release ${result.release ?? "none"}: NOT identical (${result.differences.length} differences)`,
    );
    process.exitCode = result.equal ? 0 : 1;
  } else {
    const published = await exportFromDatabase(db);
    if (!published) {
      console.error("nothing is published in the database yet");
      process.exitCode = 1;
    } else {
      writeFileSync(file, `${JSON.stringify(published.data, null, 1)}\n`);
      console.log(`release ${published.release} written to ${file}`);
    }
  }
} finally {
  await db.$client.end();
}
