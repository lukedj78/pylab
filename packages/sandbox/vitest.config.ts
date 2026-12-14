import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    // Pyodide boots in a worker thread and the security cases wait for real timeouts (and again after each kill); a busy CI runner needs room.
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
});
