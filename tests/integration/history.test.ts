/** Saved conversations: which chat they belong to, and what deleting and switching do to them. */
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ChatEngine } from "../../src/lib/chat-engine.js";
import {
  listConversations,
  loadConversation,
  saveConversation,
} from "../../src/lib/persistence.js";
import type { ChatConfig, ChatResponseChunk } from "../../src/types/chat.js";

const config = (persistKey: string | false, extra: Partial<ChatConfig> = {}): ChatConfig => ({
  provider: { kind: "openai-compatible", baseUrl: "/x", credentials: { apiKey: "" } },
  model: { id: "m" },
  persistKey,
  ...extra,
});

const saved = (id: string, content = id) => ({
  id,
  title: id,
  updatedAt: 1,
  messages: [{ id: `${id}-1`, role: "user" as const, content, createdAt: 1, status: "complete" as const }],
});

/** Makes the engine's provider answer with these chunks; the reply ends after `hold`. */
function reply(engine: ChatEngine, chunks: ChatResponseChunk[], hold?: Promise<void>) {
  (engine as unknown as { provider: unknown }).provider = {
    abort() {},
    async *stream() {
      yield* chunks;
      await hold;
    },
  };
}

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

it("keeps the conversations of each persistKey apart", async () => {
  const a = new ChatEngine(config("a"), "one");
  reply(a, [{ delta: "hi" }]);
  await a.sendUserMessage("from a");

  expect(new ChatEngine(config("b")).listConversationsMeta().map((c) => c.id)).not.toContain("one");
  expect(new ChatEngine(config("a"), "one").getMessages().map((m) => m.content)).toEqual(["from a", "hi"]);
});

it("moves the conversations saved up to 2.0.0 to the first chat that loads", () => {
  saveConversation(saved("old"));
  const first = new ChatEngine(config("a"));
  const second = new ChatEngine(config("b"));
  expect(first.listConversationsMeta().map((c) => c.title)).toContain("old");
  expect(second.listConversationsMeta().map((c) => c.title)).not.toContain("old");
  expect(listConversations()).toEqual([]);
});

it("keeps an old conversation where it was when there is no room to move it", () => {
  saveConversation(saved("old"));
  const setItem = Storage.prototype.setItem;
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key, value) {
    if (key.startsWith("a:")) throw new DOMException("full", "QuotaExceededError");
    setItem.call(this, key, value);
  });
  new ChatEngine(config("a"));
  expect(loadConversation("old")?.title).toBe("old");
});

it("starts from the other history when persistKey changes, also with persistence off in between", () => {
  saveConversation(saved("hers"), "ana");
  saveConversation(saved("his"), "ben");
  const engine = new ChatEngine(config("ana"), "hers");
  engine.updateConfig({ persistKey: false });
  engine.updateConfig({ persistKey: "ben" });
  expect(engine.getMessages()).toEqual([]);
  const ids = engine.listConversationsMeta().map((c) => c.id);
  expect(ids).toContain("his");
  expect(ids).not.toContain("hers");
});

it("deletes a conversation for good and leaves the others alone", () => {
  saveConversation(saved("one"), "a");
  saveConversation(saved("two"), "a");
  const engine = new ChatEngine(config("a"), "one");
  engine.setActiveConversationId("two");
  engine.deleteConversation("two");

  expect(listConversations("a").map((c) => c.id)).toEqual(["one"]);
  expect(engine.getActiveConversationId()).toBe("one");
  expect(engine.getMessages().map((m) => m.content)).toEqual(["one"]);
});

it("saves a reply in its own conversation when the reader has moved to another", async () => {
  const onResponse = vi.fn();
  const engine = new ChatEngine(config("a", { onResponse }), "one");
  let finish = () => {};
  reply(engine, [{ delta: "the reply" }], new Promise((r) => (finish = r)));
  const sent = engine.sendUserMessage("question");
  const other = engine.newConversation();
  finish();
  await sent;

  expect(loadConversation("one", "a")?.messages.map((m) => m.content)).toEqual(["question", "the reply"]);
  expect(loadConversation(other, "a")?.messages).toEqual([]);
  expect(onResponse.mock.calls[0][1]).toEqual({ conversationId: "one" });
});

it("does not bring back a conversation deleted while its reply arrives", async () => {
  const engine = new ChatEngine(config("a"), "one");
  let finish = () => {};
  reply(engine, [{ delta: "late" }], new Promise((r) => (finish = r)));
  const sent = engine.sendUserMessage("question");
  engine.deleteConversation("one");
  finish();
  await sent;
  expect(loadConversation("one", "a")).toBeNull();
});

it("reports once that a conversation cannot be saved", async () => {
  const onError = vi.fn();
  const engine = new ChatEngine(config("a", { onError }), "one");
  reply(engine, [{ delta: "hi" }]);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new DOMException("full", "QuotaExceededError");
  });
  await engine.sendUserMessage("question");
  expect(onError).toHaveBeenCalledTimes(1);
  expect(onError.mock.calls[0][0].message).toMatch(/could not be saved/);
  expect(engine.getMessages().at(-1)?.content).toBe("hi");
});

it("updates the UI once for tokens that arrive together", async () => {
  const engine = new ChatEngine(config(false));
  reply(engine, Array.from({ length: 200 }, () => ({ delta: "x" })));
  const listener = vi.fn();
  engine.subscribe(listener);
  await engine.sendUserMessage("question");
  // The question, the empty reply and the end, with room for a slow machine.
  expect(listener.mock.calls.length).toBeLessThan(10);
  expect(engine.getMessages().at(-1)?.content).toBe("x".repeat(200));
});
