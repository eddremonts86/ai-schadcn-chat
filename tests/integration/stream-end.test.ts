/** However a stream ends, the turn ends with it: one request, no stuck reply. */
import { afterEach, expect, it, vi } from "vitest";
import { ChatEngine } from "../../src/lib/chat-engine.js";
import type { ChatConfig } from "../../src/types/chat.js";

const token = (content: string) => `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`;

afterEach(() => vi.unstubAllGlobals());

function start(respond: (init: RequestInit) => Response) {
  const fetch = vi.fn(async (_url: string, init: RequestInit) => respond(init));
  vi.stubGlobal("fetch", fetch);
  const engine = new ChatEngine({
    provider: { kind: "openai-compatible", baseUrl: "https://api.test/v1", credentials: { apiKey: "k" } },
    model: { id: "m" },
    persistKey: false,
  } as ChatConfig);
  return { engine, fetch, last: () => engine.getMessagesSnapshot().at(-1)! };
}

it("shows the reply as streaming before its first token", () => {
  const { engine, last } = start(() => new Response(""));
  const seen: string[] = [];
  engine.subscribe(() => seen.push(last().status!));
  void engine.sendUserMessage("hi");
  expect(seen.at(-1)).toBe("streaming");
});

it("accepts a stream that never says why it finished", async () => {
  const { engine, fetch, last } = start(() => new Response(`${token("Hello")}data: [DONE]\n\n`));
  await engine.sendUserMessage("hi");
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(last()).toMatchObject({ content: "Hello", status: "complete" });
});

it("keeps the text received so far when the reader stops it", async () => {
  const { engine, fetch, last } = start((init) => {
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(token("Hel")));
        init.signal!.addEventListener("abort", () => controller.error(new DOMException("Aborted", "AbortError")));
      },
    });
    return new Response(body);
  });
  const done = engine.sendUserMessage("hi");
  await vi.waitFor(() => expect(last().content).toBe("Hel"));
  engine.abort();
  await done;
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(last()).toMatchObject({ content: "Hel", status: "error", error: { code: "aborted" } });
});
