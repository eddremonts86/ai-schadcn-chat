/**
 * UI texts: every language covers every text, a language change reaches the
 * open chat, and no English is left on screen after it.
 */
import { afterEach, describe, expect, it } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import * as React from "react";
import {
  ChatEngine,
  ChatPanel,
  ChatProvider,
  labelsDa,
  labelsEn,
  labelsEs,
  useChat,
  type ChatLabels,
} from "../../src/index.js";
import type { ChatConfig, UiConfig } from "../../src/types/chat.js";

function makeConfig(ui: UiConfig): ChatConfig {
  return {
    provider: {
      kind: "openai-compatible",
      baseUrl: "https://example.com",
      credentials: { apiKey: "test" },
    },
    model: { id: "test-model" },
    persistKey: false,
    ui,
  } as ChatConfig;
}

/** Everything a person can read or hear: text, names, tooltips, placeholders. */
function visibleTexts(): string[] {
  const out: string[] = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) out.push(walker.currentNode.textContent ?? "");
  for (const el of document.body.querySelectorAll("*")) {
    for (const name of ["aria-label", "title", "placeholder"]) {
      const value = el.getAttribute(name);
      if (value) out.push(value);
    }
  }
  return out.map((t) => t.trim()).filter(Boolean);
}

/** English texts that this language words differently. */
function englishOnly(labels: ChatLabels): Set<string> {
  const flat = (l: ChatLabels) =>
    Object.values(l).flatMap((v) => (typeof v === "function" ? [] : v));
  const own = new Set<string>(flat(labels));
  return new Set(flat(labelsEn).filter((t) => !own.has(t)));
}

afterEach(() => window.localStorage.clear());

describe.each([
  ["Spanish", labelsEs],
  ["Danish", labelsDa],
])("%s labels", (_name, labels) => {
  it("cover every text, with the key caps in the composer hint", () => {
    expect(Object.keys(labels).sort()).toEqual(Object.keys(labelsEn).sort());
    for (const [key, value] of Object.entries(labels)) {
      if (typeof value === "string") expect(value, key).not.toBe("");
    }
    expect(labels.inputHint).toContain("{enter}");
    expect(labels.inputHint).toContain("{shiftEnter}");
  });

  it("leave no English in the panel, the menus or the agent dialog", async () => {
    render(<ChatPanel config={makeConfig({ labels })} />);
    const english = englishOnly(labels);
    const leftovers = () => visibleTexts().filter((t) => english.has(t));
    const openMenu = (name: string) =>
      fireEvent.keyDown(screen.getByRole("button", { name }), { key: "Enter" });

    expect(leftovers()).toEqual([]);

    openMenu(labels.conversationHistory);
    expect(within(screen.getByRole("menu")).getByText(labels.newChat)).toBeInTheDocument();
    expect(leftovers()).toEqual([]);
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });

    openMenu(labels.more);
    fireEvent.click(screen.getByRole("menuitem", { name: labels.manageAgents }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(leftovers()).toEqual([]);

    fireEvent.click(screen.getByRole("button", { name: labels.newAgent }));
    expect(screen.getByText(labels.systemPrompt)).toBeInTheDocument();
    expect(leftovers()).toEqual([]);
  });
});

describe("changing ui at runtime", () => {
  let chat: ReturnType<typeof useChat>;
  function Probe() {
    chat = useChat();
    return null;
  }
  const app = (ui: UiConfig) => (
    <ChatProvider config={makeConfig(ui)}>
      <Probe />
      <ChatPanel config={makeConfig(ui)} />
    </ChatProvider>
  );

  it("switches the language and keeps the draft and the selected model", () => {
    const { rerender } = render(app({ title: "Help" }));
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "draft" } });
    act(() => chat.updateConfig({ model: { id: "picked-model" } }));

    rerender(app({ title: "Help", labels: labelsEs, locale: "es" }));

    expect(screen.getByRole("button", { name: labelsEs.newChat })).toBeInTheDocument();
    expect(screen.getByRole("textbox")).toHaveValue("draft");
    expect(chat.config.model.id).toBe("picked-model");

    rerender(app({ title: "Help" }));
    expect(screen.getByRole("button", { name: labelsEn.newChat })).toBeInTheDocument();
  });

  it("translates the built-in agent that is in use", async () => {
    const { rerender } = render(app({}));
    fireEvent.keyDown(screen.getByRole("button", { name: labelsEn.more }), { key: "Enter" });
    fireEvent.click(screen.getByRole("menuitem", { name: labelsEn.manageAgents }));
    fireEvent.click(await screen.findByText(labelsEn.agentCoderName));
    expect(chat.config.ui?.title).toBe(labelsEn.agentCoderName);

    rerender(app({ labels: labelsDa }));
    expect(chat.config.ui?.title).toBe(labelsDa.agentCoderName);
    expect(chat.config.ui?.suggestions).toEqual(labelsDa.agentCoderSuggestions);
  });

  it("keeps English for the texts a partial set leaves out", () => {
    render(<ChatPanel config={makeConfig({ labels: { newChat: "Start over" } })} />);
    expect(screen.getByRole("button", { name: "Start over" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: labelsEn.sendMessage })).toBeInTheDocument();
  });
});

describe("conversation titles", () => {
  it("are empty until there is a message, so the UI can translate them", () => {
    const engine = new ChatEngine(makeConfig({}));
    expect(engine.listConversationsMeta().map((c) => c.title)).toEqual([""]);
  });
});
