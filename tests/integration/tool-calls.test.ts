/**
 * A tool call goes all the way round against each API's wire format: streamed
 * arguments, handlers, and the second request carrying calls and results.
 */
import { afterEach, expect, it, vi } from "vitest";
import { ChatEngine } from "../../src/lib/chat-engine.js";
import { normalizePrompt } from "../../src/providers/base.js";
import type { ChatConfig, ChatMessage, ProviderKind } from "../../src/types/chat.js";

const sse = (events: unknown[]) =>
  new Response(events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(""), {
    status: 200,
    headers: { "content-type": "text/event-stream" },
  });

const openAiDelta = (delta: unknown, finish_reason: string | null = null) => ({
  choices: [{ delta, finish_reason }],
});

const openAi = [
  [
    openAiDelta({ tool_calls: [{ index: 0, id: "a", function: { name: "add", arguments: "" } }] }),
    openAiDelta({ tool_calls: [{ index: 0, function: { arguments: '{"x":1,' } }] }),
    openAiDelta({ tool_calls: [{ index: 0, function: { arguments: '"y":2}' } }] }),
    openAiDelta({ tool_calls: [{ index: 1, id: "b", function: { name: "fail", arguments: "{}" } }] }),
    openAiDelta({}, "tool_calls"),
  ],
  [openAiDelta({ content: "It is 3" }), openAiDelta({}, "stop")],
];

const block = (index: number, id: string, name: string, parts: string[]) => [
  { type: "content_block_start", index, content_block: { type: "tool_use", id, name } },
  ...parts.map((partial_json) => ({
    type: "content_block_delta",
    index,
    delta: { type: "input_json_delta", partial_json },
  })),
  { type: "content_block_stop", index },
];

const anthropic = [
  [
    ...block(0, "a", "add", ['{"x":1,', '"y":2}']),
    ...block(1, "b", "fail", ["{}"]),
    { type: "message_delta", delta: { stop_reason: "tool_use" } },
    { type: "message_stop" },
  ],
  [
    { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "It is 3" } },
    { type: "message_delta", delta: { stop_reason: "end_turn" } },
    { type: "message_stop" },
  ],
];

async function run(kind: ProviderKind, replies: unknown[][]) {
  const bodies: { messages: unknown[] }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(init.body as string));
      return sse(replies[bodies.length - 1]);
    }),
  );
  const parameters = { type: "object" };
  const running: number[] = [];
  const add = vi.fn(({ x, y }: Record<string, unknown>) => {
    running.push(engine.getActiveToolCallCount());
    return Number(x) + Number(y);
  });
  const engine = new ChatEngine({
    provider: { kind, baseUrl: "https://api.test", credentials: { apiKey: "k" } },
    model: { id: "m" },
    systemPrompt: "",
    persistKey: false,
    tools: [
      { name: "add", description: "", parameters, handler: add },
      { name: "fail", description: "", parameters, handler: () => { throw new Error("nope"); } },
    ],
  } as ChatConfig);
  await engine.sendUserMessage("1 + 2?");
  return { engine, bodies, add, running };
}

afterEach(() => vi.unstubAllGlobals());

it.each([
  ["openai", openAi],
  ["anthropic", anthropic],
] as const)("runs the tools and answers with their results (%s)", async (kind, replies) => {
  const { engine, bodies, add, running } = await run(kind, replies as unknown[][]);

  expect(add.mock.calls[0][0]).toEqual({ x: 1, y: 2 });
  expect(running).toEqual([2]);
  expect(engine.getActiveToolCallCount()).toBe(0);
  expect(bodies).toHaveLength(2);
  expect(engine.getMessages().map((m) => [m.role, m.status, m.content])).toEqual([
    ["user", "complete", "1 + 2?"],
    ["assistant", "complete", ""],
    ["tool", "complete", "3"],
    ["tool", "complete", "Error: nope"],
    ["assistant", "complete", "It is 3"],
  ]);
  expect(engine.getMessages()[1].toolCalls?.map((tc) => tc.status)).toEqual(["complete", "error"]);
});

it("sends calls and results in the OpenAI format", async () => {
  const { bodies } = await run("openai", openAi);
  const call = (id: string, name: string, args: string) => ({
    id,
    type: "function",
    function: { name, arguments: args },
  });
  expect(bodies[1].messages).toEqual([
    { role: "user", content: "1 + 2?" },
    {
      role: "assistant",
      content: null,
      tool_calls: [call("a", "add", '{"x":1,"y":2}'), call("b", "fail", "{}")],
    },
    { role: "tool", tool_call_id: "a", content: "3" },
    { role: "tool", tool_call_id: "b", content: "Error: nope" },
  ]);
});

it("sends calls and results in the Anthropic format", async () => {
  const { bodies } = await run("anthropic", anthropic);
  expect(bodies[1].messages).toEqual([
    { role: "user", content: "1 + 2?" },
    {
      role: "assistant",
      content: [
        { type: "tool_use", id: "a", name: "add", input: { x: 1, y: 2 } },
        { type: "tool_use", id: "b", name: "fail", input: {} },
      ],
    },
    {
      role: "user",
      content: [
        { type: "tool_result", tool_use_id: "a", content: "3" },
        { type: "tool_result", tool_use_id: "b", content: "Error: nope" },
      ],
    },
  ]);
});

it("leaves out calls and results that lost their other half", () => {
  const message = (m: Partial<ChatMessage>) =>
    ({ id: "x", content: "", status: "complete", createdAt: 0, ...m }) as ChatMessage;
  const toolCalls = [{ id: "gone", name: "t", arguments: {}, status: "running" as const }];
  const { messages } = normalizePrompt({ systemPrompt: "" } as ChatConfig, [
    message({ role: "tool", toolCallId: "trimmed", content: "1" }),
    message({ role: "assistant", toolCalls }),
    message({ role: "assistant", content: "text", toolCalls }),
    message({ role: "user", content: "hi" }),
  ]);
  expect(messages.map((m) => [m.role, m.content, m.toolCalls?.length ?? 0])).toEqual([
    ["assistant", "text", 0],
    ["user", "hi", 0],
  ]);
});
