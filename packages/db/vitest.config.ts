import { defineConfig } from "vitest/config";

// Each test starts an in-process Postgres (PGlite) and applies every migration: seconds, not milliseconds.
export default defineConfig({ test: { testTimeout: 90_000, hookTimeout: 90_000 } });
