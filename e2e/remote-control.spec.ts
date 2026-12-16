/**
 * Two-way control: a browser takes control of the streamed robot with the token,
 * drives it with the sliders, and other viewers see it happen.
 * (playwright.config.ts starts the stream server with CONTROL_TOKEN=e2e-token.)
 */
import { expect, test, type Page } from "@playwright/test";
import { openApp, openTab, setSlider } from "./helpers";

async function goLive(page: Page) {
  await openApp(page);
  await page.getByRole("radio", { name: "live" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Connected" })).toBeVisible();
}

async function takeControl(page: Page, token: string) {
  await page.getByLabel("Control token").fill(token);
  await page.getByRole("button", { name: "Take control" }).click();
}

test.describe.configure({ mode: "serial" }); // they share one server-side robot

test("a wrong token is refused", async ({ page }) => {
  await goLive(page);
  await takeControl(page, "not-the-token");
  await openTab(page, "Log");
  await expect(page.getByText("Control refused: wrong token")).toBeVisible();
  await expect(page.getByLabel("base angle")).toBeDisabled();
});

test("with the token, the sliders drive the streamed arm", async ({ page, browser }) => {
  await goLive(page);
  await takeControl(page, "e2e-token");
  await openTab(page, "Log");
  await expect(page.getByText("You took control of the streamed robot")).toBeVisible();
  await expect(page.getByText("You're driving")).toBeVisible();

  // Another viewer sees someone else driving
  const viewer = await browser.newPage();
  await goLive(viewer);
  await expect(viewer.getByText("Another user", { exact: true })).toBeVisible();
  await expect(viewer.getByRole("button", { name: "Take control" })).toBeVisible();

  // Command the shoulder; the actual angle catches up (max 120°/s)
  await setSlider(page, "shoulder angle", -45);
  await expect(page.getByText("cmd -45.0°")).toBeVisible();
  // The actual angle, read from the chart's text alternative (it lags the command until it arrives)
  await expect(page.getByText(/shoulder -45 degrees/)).toBeAttached({ timeout: 5_000 });
  await expect(viewer.getByText(/shoulder -45 degrees/)).toBeAttached({ timeout: 5_000 });

  await page.getByRole("button", { name: "Release control" }).click();
  await openTab(page, "Log");
  await expect(page.getByText(/Control handed back to the program/)).toBeVisible();
  await openTab(viewer, "Log");
  await expect(viewer.getByText("The program is driving the robot again")).toBeVisible();
  await viewer.close();
});
