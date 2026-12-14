import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    // Each item test starts python3 (the whole bank runs it a few hundred times): the 5 s default is too tight when
    // the runner is busy with other jobs.
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
