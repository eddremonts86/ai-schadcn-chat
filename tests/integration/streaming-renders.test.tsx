/**
 * A streaming reply must render its own row only. Rendering every message on
 * every token is what made long chats slow.
 */
import { beforeEach, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import * as React from "react";
import type { ChatConfig, ChatMessage } from "../../src/types/chat.js";

const rendered = vi.hoisted(() => ({ rows: [] as string[] }));

// MessageItem calls splitReasoning once per render of an assistant message.
vi.mock("../../src/components/chat/ReasoningPanel.js", async (original) => {
  const real =
    await original<typeof import("../../src/components/chat/ReasoningPanel.js")>();
  return {
    ...real,
    splitReasoning: (content: string) => {
      rendered.rows.push(content);
      return real.splitReasoning(content);
    },
  };
});

import { ChatPanel, ChatProvider, useChat } from "../../src/index.js";

const config = {
  provider: { kind: "openai-compatible", baseUrl: "/x", credentials: { apiKey: "" } },
  model: { id: "m" },
  persistKey: false,
} as ChatConfig;

type EngineInternals = {
  conversations: Map<string, { messages: ChatMessage[] }>;
  emit: () => void;
};

let engine: EngineInternals;
let messages: ChatMessage[];

function Grab() {
  const chat = useChat();
  engine = chat.engine as unknown as EngineInternals;
  messages = engine.conversations.get(chat.conversationId)!.messages;
  return null;
}

beforeEach(() => {
  render(
    <ChatProvider config={config}>
      <Grab />
      <ChatPanel config={config} />
    </ChatProvider>,
  );
  act(() => {
    for (let i = 0; i < 20; i++) {
      messages.push({ id: `m${i}`, role: "assistant", content: `old ${i}`, status: "complete", createdAt: 1 });
    }
    messages.push({ id: "live", role: "assistant", content: "Hel", status: "streaming", createdAt: 1 });
    engine.emit();
  });
  rendered.rows = [];
});

it("renders only the streaming row when a token arrives", () => {
  // The engine changes the streaming message in place.
  act(() => {
    messages.at(-1)!.content = "Hello";
    engine.emit();
  });
  expect(screen.getByText("Hello")).toBeInTheDocument();
  expect(new Set(rendered.rows)).toEqual(new Set(["Hello"]));
});

it("still shows a change to an older message", () => {
  act(() => {
    messages[3].content = "corrected";
    engine.emit();
  });
  expect(screen.getByText("corrected")).toBeInTheDocument();
  expect(new Set(rendered.rows)).toEqual(new Set(["corrected"]));
});
