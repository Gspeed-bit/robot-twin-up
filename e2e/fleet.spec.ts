/**
 * Multiple robots: the server simulates a fleet, a browser picks which one to watch,
 * and control is per robot.
 */
import { expect, test, type Page } from "@playwright/test";
import { openApp, openTab } from "./helpers";

async function goLive(page: Page) {
  await openApp(page);
  await page.getByRole("radio", { name: "live" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Connected" })).toBeVisible();
}

const robotButton = (page: Page, name: string) => page.getByRole("list", { name: "Robots" }).getByRole("button", { name: new RegExp(name) });

test.describe.configure({ mode: "serial" }); // they share the server's robots

test("lists the fleet and switches the watched robot", async ({ page }) => {
  await goLive(page);
  await expect(page.getByRole("list", { name: "Robots" }).getByRole("button")).toHaveCount(3);
  await expect(robotButton(page, "Cell 1")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Cell 1 (live)");

  await robotButton(page, "Cell 2").click();
  await expect(robotButton(page, "Cell 2")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Cell 2 (live)");
  await openTab(page, "Log");
  await expect(page.getByText("Watching Cell 2")).toBeVisible();
});

test("control is per robot", async ({ page, browser }) => {
  await goLive(page);
  await robotButton(page, "Cell 2").click();
  await page.getByLabel("Control token").fill("e2e-token");
  await page.getByRole("button", { name: "Take control" }).click();
  await expect(page.getByText("You're driving")).toBeVisible();

  // Someone watching Cell 3 still sees the program driving it, and Cell 2 as remote in the overview
  // (Cell 1 is left alone: remote-control.spec.ts drives it, possibly at the same time)
  const viewer = await browser.newPage();
  await goLive(viewer);
  await robotButton(viewer, "Cell 3").click();
  await expect(viewer.getByText("The built-in program")).toBeVisible();
  await expect(robotButton(viewer, "Cell 2")).toContainText("Remote");
  await expect(robotButton(viewer, "Cell 3")).toContainText("Program");

  // Switching robots hands control back
  await robotButton(page, "Cell 3").click();
  await openTab(page, "Log");
  await expect(page.getByText(/Control handed back to the program \(you switched robots\)/)).toBeVisible();
  await expect(robotButton(viewer, "Cell 2")).toContainText("Program");
  await viewer.close();
});
