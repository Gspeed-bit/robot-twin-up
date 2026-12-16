import { defineConfig } from "vitest/config";

/**
 * Unit tests only. The browser tests in e2e/ are run by Playwright (pnpm e2e),
 * so Vitest must not pick up their *.spec.ts files.
 */
export default defineConfig({
  test: {
    include: ["src/**/*.test.ts", "server/**/*.test.ts"],
  },
});
