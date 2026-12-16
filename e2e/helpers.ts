import { expect, type Page } from "@playwright/test";

/** Opens the dashboard and waits until the 3D scene has drawn its first frame. */
export async function openApp(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Robot Twin/ })).toBeVisible();
  await expect(page.locator("canvas")).toBeVisible();
  await expect(page.getByText("Loading 3D scene…")).toHaveCount(0);
}

/**
 * Switches a floating panel to one of its tabs (e.g. "Tasks", "Record", "Log").
 * Only the active tab's content is on the page, so tests open the tab before using what's in it.
 */
export async function openTab(page: Page, name: string) {
  // ^name: a tab's name can carry its badge too ("Record recording", "Alarms 3")
  await page.getByRole("tab", { name: new RegExp(`^${name}`) }).click();
}

/**
 * Sets a range slider the way a user's drag would: React listens for "input" events,
 * and a plain `el.value = x` doesn't fire one, so we use the native setter and dispatch it.
 */
export async function setSlider(page: Page, label: string, value: number) {
  await page.getByLabel(label).evaluate((el, v) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    setter.call(el, String(v));
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, value);
}

/** Fails the test on any page error, so a crash in a handler can't hide behind a passing check. */
export function failOnPageErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  return () => expect(errors, "uncaught errors in the page").toEqual([]);
}
