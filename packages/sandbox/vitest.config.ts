import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    // Pyodide boots in a worker thread and the security cases wait for real timeouts.
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
