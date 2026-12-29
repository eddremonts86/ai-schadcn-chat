import { expect, test, type Page } from "@playwright/test";

const paragraphs = (n: number) =>
  Array.from({ length: n }, (_, i) => `Paragraph ${i} with enough words to fill a line or two.`).join("\n\n");

/** Answers every request with a long reply, a few words at a time. */
async function slowReplies(page: Page) {
  await page.addInitScript((text) => {
    const original = window.fetch;
    window.fetch = async (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      if (!url.includes("/chat/completions")) return original(input, init);
      const encoder = new TextEncoder();
      return new Response(
        new ReadableStream({
          async start(controller) {
            for (const content of text.match(/[\s\S]{1,40}/g) ?? []) {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`));
              await new Promise((r) => setTimeout(r, 25));
            }
            controller.close();
          },
        }),
        { headers: { "content-type": "text/event-stream" } },
      );
    };
  }, paragraphs(40));
}

function chat(page: Page) {
  const panel = page.locator("[data-chat-panel]").first();
  const viewport = panel.locator("[data-slot=message-scroller-viewport]");
  return {
    panel,
    toEnd: () => viewport.evaluate((el) => Math.round(el.scrollHeight - el.scrollTop - el.clientHeight)),
    scrollTop: () => viewport.evaluate((el) => Math.round(el.scrollTop)),
    scrollTo: (top: number) => viewport.evaluate((el, y) => el.scrollTo({ top: y, behavior: "instant" }), top),
    async send(text: string) {
      await panel.getByRole("textbox").fill(text);
      await panel.getByRole("textbox").press("Enter");
    },
    /** The reply is complete. Read from the list: screen readers get a second copy of it. */
    done: () => expect(viewport.getByText("Paragraph 39")).toHaveCount(1, { timeout: 20_000 }),
  };
}

test("a saved conversation opens at its end and follows the next reply", async ({ page }) => {
  await slowReplies(page);
  // Stored the way 2.0.0 did, so this also covers the move to `persistKey`.
  await page.addInitScript((text) => {
    const message = (id: string, role: string) => ({ id, role, content: text, createdAt: 1, status: "complete" });
    localStorage.setItem(
      "ai-schadcn-chat:conversation:old",
      JSON.stringify({ id: "old", title: "Old chat", updatedAt: 1, messages: [message("1", "user"), message("2", "assistant")] }),
    );
  }, paragraphs(20));
  await page.goto("/");
  const { panel, toEnd, send, done } = chat(page);
  await panel.getByRole("button", { name: "Conversation history" }).click();
  await page.getByRole("button", { name: /Old chat/ }).click();
  await expect(panel.getByText("Paragraph 19").first()).toBeAttached();
  await expect.poll(toEnd).toBeLessThanOrEqual(4);
  await page.keyboard.press("Escape");

  await send("Go on");
  await expect(panel.getByText("Paragraph 25")).toHaveCount(1, { timeout: 20_000 });
  await expect.poll(toEnd).toBeLessThanOrEqual(4);
  await done();
  await expect.poll(toEnd).toBeLessThanOrEqual(4);
});

test("a reader who scrolls up during a reply stays there until they send a message", async ({ page }) => {
  await slowReplies(page);
  await page.goto("/");
  const { panel, toEnd, scrollTop, scrollTo, send, done } = chat(page);
  await send("Tell me a lot");
  await expect(panel.getByText("Paragraph 30")).toHaveCount(1, { timeout: 20_000 });
  await scrollTo(100);
  await done();
  expect(await scrollTop()).toBe(100);

  await send("And now?");
  await expect.poll(toEnd).toBeLessThanOrEqual(4);
});
