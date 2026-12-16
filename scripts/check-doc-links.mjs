#!/usr/bin/env node
// Checks that every official-docs reference (packages/curriculum/src/doc-links.ts) still resolves, in both languages:
// the page answers 200 and the anchor exists on it. Run: `node scripts/check-doc-links.mjs`. Needs network, so CI runs it
// nightly (.github/workflows/doc-links.yml), not on every PR. Exit code 0 when all links are alive, 1 otherwise.
import { DOC_REFS, docUrl } from "../packages/curriculum/src/doc-links.ts";

const wanted = new Map(); // page url -> set of anchors
for (const refs of Object.values(DOC_REFS)) {
  for (const ref of refs) {
    for (const lang of ["en", "it"]) {
      const url = docUrl(ref, lang);
      const [page, anchor] = url.split("#");
      if (!wanted.has(page)) wanted.set(page, new Set());
      if (anchor) wanted.get(page).add(anchor);
    }
  }
}

const problems = [];
for (const [page, anchors] of wanted) {
  let html = "";
  try {
    const response = await fetch(page, {
      headers: { "user-agent": "pylab-doc-links/1" },
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) {
      problems.push(`${page} -> HTTP ${response.status}`);
      continue;
    }
    html = await response.text();
  } catch (error) {
    problems.push(`${page} -> ${error.message}`);
    continue;
  }
  for (const anchor of anchors) {
    if (!html.includes(`id="${anchor}"`)) problems.push(`${page}#${anchor} -> anchor not found`);
  }
}

console.log(`checked ${wanted.size} pages`);
if (problems.length > 0) {
  console.error(`${problems.length} broken:\n${problems.join("\n")}`);
  process.exit(1);
}
