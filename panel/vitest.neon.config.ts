/**
 * Real-PostgreSQL checks against a throwaway Neon branch (D-078, D-406).
 * Not part of `pnpm test`: run by hand with
 *   NEON_TEST_DATABASE_URL=… NEON_PHASE=pre|post pnpm vitest run --config vitest.neon.config.ts
 * The tests refuse to run against the production endpoint.
 */
import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/neon/**/*.test.ts"],
    setupFiles: ["tests/setup.ts"],
    fileParallelism: false,
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "@emails": path.resolve(import.meta.dirname, "emails"),
      "server-only": path.resolve(import.meta.dirname, "tests/stubs/server-only.ts"),
    },
  },
});
