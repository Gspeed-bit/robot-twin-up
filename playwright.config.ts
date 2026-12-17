/**
 * End-to-end tests: a real Chromium drives the real app (built with `next build`)
 * talking to the real WebSocket server. Unit tests prove the maths; these prove
 * the pieces are wired together the way a user sees them.
 *
 *   pnpm e2e              build + start both servers, run the tests
 *   pnpm e2e --ui         same, with Playwright's step-by-step viewer
 */
import { defineConfig, devices } from "@playwright/test";

const CI = !!process.env.CI;

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  // One test at a time on CI: the free runners are small, and every page renders WebGL in software
  workers: CI ? 1 : undefined,
  forbidOnly: CI, // a stray test.only must not silently skip the rest in CI
  retries: CI ? 1 : 0,
  reporter: CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://localhost:3000",
    trace: "retain-on-failure", // a full replay of any failing test, viewable with `playwright show-trace`
    viewport: { width: 1440, height: 1000 },
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 1000 },
        // CI machines have no GPU: SwiftShader renders WebGL in software so Babylon.js still runs
        launchOptions: {
          args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
          // Optional: use an installed Chrome instead of Playwright's own download
          executablePath: process.env.CHROME_PATH || undefined,
        },
      },
    },
  ],
  webServer: [
    {
      command: "pnpm stream",
      port: 8080,
      env: { CONTROL_TOKEN: "e2e-token" }, // a known token so the tests can take control
      reuseExistingServer: !CI,
    },
    {
      // Production build, like a real deploy (and much faster to load than dev mode)
      command: "pnpm build && pnpm start",
      url: "http://localhost:3000",
      timeout: 180_000,
      reuseExistingServer: !CI,
    },
  ],
});
