import { createRequire } from "node:module";
import { expect, test, type Page } from "@playwright/test";

const axePath = createRequire(import.meta.url).resolve("axe-core/axe.min.js");

/** WCAG A and AA problems inside `selector`, one line each. */
async function problems(page: Page, selector: string) {
  await page.addScriptTag({ path: axePath });
  return page.evaluate(async (scope) => {
    const { axe } = window as unknown as { axe: typeof import("axe-core") };
    const { violations } = await axe.run(scope, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] });
    return violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.html.slice(0, 120)} ${n.any[0]?.message ?? ""}`));
  }, selector);
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`sends a message, shows the reply and is accessible (${colorScheme})`, async ({ page }) => {
    // Animations end at once, so contrast is not measured halfway through a fade.
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    const reply = "Use `map`, see [the docs](https://example.com):\n\n```ts\nconst a = 1; // one\n```";
    await page.route("**/chat/completions", (route) =>
      route.fulfill({
        contentType: "text/event-stream",
        body: `data: ${JSON.stringify({ choices: [{ delta: { content: reply }, finish_reason: "stop" }] })}\n\n`,
      }),
    );
    await page.goto("/");
    // axe skips contrast over an image, and the demo paints a soft gradient behind the panel.
    // Without transitions, the message actions are measured at their final opacity.
    await page.addStyleTag({
      content: ".app-mesh { background-image: none !important } * { transition: none !important }",
    });
    const panel = page.locator("[data-chat-panel]").first();
    await panel.scrollIntoViewIfNeeded();
    expect(await problems(page, "[data-chat-panel]")).toEqual([]);

    await panel.getByRole("textbox").fill("How do I change a list?");
    await panel.getByRole("textbox").press("Enter");
    await expect(panel.getByText("How do I change a list?")).toBeVisible();
    await expect(panel.locator("pre")).toContainText("const a = 1;");
    await panel.locator("pre").hover();
    expect(await problems(page, "[data-chat-panel]")).toEqual([]);

    await panel.getByRole("button", { name: "More" }).click();
    await page.getByRole("menuitem", { name: /Manage agents/ }).click();
    await page.getByRole("button", { name: "New agent" }).click();
    await expect(page.getByLabel("System prompt")).toBeVisible();
    expect(await problems(page, "[role=dialog]")).toEqual([]);

    // The select shows the label of its value, and its list is above the dialog.
    const tone = page.getByRole("combobox", { name: "Tone" });
    await expect(tone).toHaveText("Friendly");
    await tone.click();
    expect(await problems(page, "[role=listbox]")).toEqual([]);
    await page.getByRole("option", { name: "Concise" }).click();
    await expect(tone).toHaveText("Concise");
    await expect(page.getByRole("listbox")).toBeHidden();
  });
}

test("menus and dialogs work with the keyboard and give the focus back", async ({ page }) => {
  await page.goto("/");
  const more = page.locator("[data-chat-panel]").first().getByRole("button", { name: "More" });
  await more.focus();
  await page.keyboard.press("Enter");
  const manage = page.getByRole("menuitem", { name: /Manage agents/ });
  await expect(manage).toBeFocused();
  expect(await problems(page, "[role=menu]")).toEqual([]);
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: /Clear this conversation/ })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(more).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(manage).toBeFocused();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  for (let i = 0; i < 12; i++) await page.keyboard.press("Tab");
  expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(more).toBeFocused();
});
