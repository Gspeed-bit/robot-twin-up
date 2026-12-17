/**
 * The main user journeys, end to end. Each test starts from a fresh page.
 */
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";
import { failOnPageErrors, openApp, openTab, setSlider } from "./helpers";

test("loads the dashboard and the 3D scene", async ({ page }) => {
  const noErrors = failOnPageErrors(page);
  await openApp(page);
  await expect(page.getByRole("heading", { name: "Joints" })).toBeVisible();
  await expect(page.getByLabel("base angle")).toHaveValue("30"); // the Ready pose
  noErrors();
});

test("moving a slider moves the arm", async ({ page }) => {
  await openApp(page);
  const tip = page.getByText("Tip y", { exact: true }).locator(".."); // the gripper height read-out
  const before = await tip.innerText();
  await setSlider(page, "shoulder angle", -40);
  await expect(page.getByText("-40.0°")).toBeVisible();
  await expect(tip).not.toHaveText(before); // forward kinematics recomputed the gripper position
});

test("live mode connects to the WebSocket stream", async ({ page }) => {
  await openApp(page);
  await page.getByRole("radio", { name: "live" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Connected" })).toBeVisible();
  await openTab(page, "Log");
  await expect(page.getByText("Connected to the joint stream")).toBeVisible();
  // Frames keep arriving: the base angle changes on its own
  const angle = page.getByLabel("base angle");
  const first = await angle.inputValue();
  await expect.poll(() => angle.inputValue(), { timeout: 5_000 }).not.toBe(first);
});

test("in live mode the streamed robot runs its work cycle", async ({ page }) => {
  await openApp(page);
  await page.getByRole("radio", { name: "live" }).click();
  const task = page.getByRole("status", { name: "Robot task" });
  await expect(task).toContainText(/in box/);
  // Within one cycle (about 14 s) the arm drops a block into the box
  await openTab(page, "Log");
  await expect(page.getByText(/Block placed in the box/).first()).toBeVisible({ timeout: 30_000 });
});

test("pick and place drops a block into the box", async ({ page }) => {
  await openApp(page);
  await openTab(page, "Tasks");
  await expect(page.getByText("0/12 in box")).toBeVisible();
  await page.getByRole("button", { name: /Pick block/ }).click();
  await expect(page.getByText("1/12 in box")).toBeVisible({ timeout: 30_000 });
  await openTab(page, "Log");
  await expect(page.getByText(/Dropped the block into the box/)).toBeVisible();
});

test("driving the gripper into the floor raises a collision", async ({ page }) => {
  await openApp(page);
  await setSlider(page, "base angle", 0);
  await setSlider(page, "shoulder angle", -60);
  await setSlider(page, "elbow angle", -110);
  await expect(page.getByRole("alert").filter({ hasText: "Collision" })).toContainText(/gripper hits the floor/i); // capitalised by CSS only
  await openTab(page, "Tasks");
  await page.getByRole("button", { name: "Ready" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Collision" })).toHaveCount(0);
});

test("a recording can be exported and imported again", async ({ page }, testInfo) => {
  await openApp(page);
  await openTab(page, "Record");
  await page.getByRole("button", { name: /^Record$/ }).click();
  await openTab(page, "Tasks");
  await page.getByRole("button", { name: "Wave" }).click();
  await page.waitForTimeout(1500);
  await openTab(page, "Record");
  await page.getByRole("button", { name: /Stop/ }).click();

  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export JSON" }).click()]);
  expect(download.suggestedFilename()).toMatch(/^robot-twin-.*\.json$/);
  const file = testInfo.outputPath(download.suggestedFilename()); // keep the real name for the import log
  await download.saveAs(file);
  // The file keeps the gripper and blocks too, so a replay shows them (not only the arm)
  const saved = JSON.parse(await readFile(file, "utf8"));
  expect(saved.cells.length).toBeGreaterThan(0);

  await page.getByRole("button", { name: "Clear" }).first().click();
  await page.getByLabel("Import a recording").setInputFiles(file);
  await openTab(page, "Log");
  await expect(page.getByText(/Imported robot-twin-.*\.json/)).toBeVisible();
  await page.getByRole("button", { name: /Play/ }).click();
  await expect(page.getByText(/Replaying at 1×/)).toBeVisible();
});

test("dark mode is remembered after a reload", async ({ page }) => {
  await openApp(page);
  await page.getByRole("button", { name: /dark mode/i }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

test("panels can be hidden and shown, and the layout is remembered", async ({ page }) => {
  await openApp(page);
  const controls = page.getByRole("complementary", { name: "Controls" });
  await expect(controls).toBeVisible();
  await page.getByRole("button", { name: "Hide controls" }).click();
  await expect(controls).toHaveCount(0);
  await page.keyboard.press("g"); // shortcut: hide the graph
  await expect(page.getByRole("region", { name: "Joint angle graph" })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: /Robot Twin/ })).toBeVisible();
  await expect(controls).toHaveCount(0);
  const insights = page.getByRole("complementary", { name: "Insights" });
  await page.keyboard.press("f"); // Focus: hide everything…
  await expect(insights).toHaveCount(0);
  await page.keyboard.press("f"); // …and bring back what was open
  await expect(insights).toBeVisible();
  await page.getByRole("button", { name: /^Controls/ }).click();
  await expect(controls).toBeVisible();
});

for (const theme of ["light", "dark"] as const) {
  test(`has no WCAG 2.1 AA violations (${theme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await openApp(page);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
}
