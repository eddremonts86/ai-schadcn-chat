/** Every option of `config.ui` that has no test elsewhere does what the README says. */
import { expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import * as React from "react";
import {
  ChatPanel,
  ChatProvider,
  Markdown,
  useChat,
  type ChatConfig,
  type ChatMessage,
  type ChatPanelProps,
  type UiConfig,
} from "../../src/index.js";

const base = {
  provider: { kind: "openai-compatible", baseUrl: "/x", credentials: { apiKey: "" } },
  model: { id: "m" },
  persistKey: false,
} as ChatConfig;

const history: ChatMessage[] = [
  { id: "1", role: "user", content: "question", status: "complete", createdAt: 1 },
  { id: "2", role: "assistant", content: "**answer**", status: "complete", createdAt: 1 },
];

function Panel(props: Omit<ChatPanelProps, "config">) {
  const { engine, conversationId } = useChat();
  React.useState(() => {
    const { conversations } = engine as unknown as {
      conversations: Map<string, { messages: ChatMessage[] }>;
    };
    conversations.get(conversationId)!.messages.push(...history);
    return null;
  });
  React.useEffect(() => engine.updateConfig({}), [engine]);
  return <ChatPanel config={base} {...props} />;
}

function show(ui: UiConfig, props: Omit<ChatPanelProps, "config"> = {}) {
  const { container } = render(
    <ChatProvider config={{ ...base, ui }}>
      <Panel {...props} />
    </ChatProvider>,
  );
  return container.querySelector<HTMLElement>("[data-density]")!;
}

it("takes layout, corner, size and class from the config", () => {
  const root = show({ layout: "floating", position: "top-left", height: 400, width: "50%", className: "mine" });
  expect(root).toHaveClass("fixed", "top-5", "left-5", "mine");
  expect(root).toHaveStyle({ height: "400px", width: "50%" });
});

it("lets the panel's own props win", () => {
  const root = show(
    { layout: "floating", renderHeader: () => "config header", renderFooter: () => "config footer" },
    { layout: "fullpage", renderHeader: () => "prop header" },
  );
  expect(root).not.toHaveClass("fixed");
  expect(root).toHaveTextContent("prop header");
  expect(root).not.toHaveTextContent("config header");
  expect(root).toHaveTextContent("config footer");
});

it("passes renderSendButton to the composer", () => {
  show({}, { renderSendButton: () => <button type="submit">Go</button> });
  expect(screen.getByRole("button", { name: "Go" })).toBeInTheDocument();
});

it("lets renderMessage replace some messages and keep the rest", () => {
  show({
    renderMessage: (msg, defaultRender) =>
      msg.role === "assistant" ? <mark>{msg.content}</mark> : defaultRender(),
  });
  expect(screen.getByText("**answer**").tagName).toBe("MARK");
  expect(screen.getByText("question")).toBeInTheDocument();
});

it("shows plain text without Markdown, and no tokens", () => {
  show({ enableMarkdown: false, showTokenCount: false });
  expect(screen.getByText("**answer**")).toBeInTheDocument();
  expect(screen.queryByText(/tokens/)).toBeNull();
});

it("shows Markdown and tokens by default", () => {
  show({});
  expect(screen.getByText("answer").tagName).toBe("STRONG");
  expect(screen.getByText(/tokens/)).toBeInTheDocument();
});

it("uses the app's Markdown components", () => {
  show({ markdownComponents: { strong: ({ children }) => <em>{children}</em> } });
  expect(screen.getByText("answer").tagName).toBe("EM");
});

it("turns remote images into links when they are off", () => {
  const source = [
    "![chart](https://other.test/a.png)",
    "![](//other.test/b.png)",
    "![own](/local.png)",
    "[![badge](https://other.test/c.png)](https://other.test/page)",
    '<picture><source srcset="https://other.test/d.png"><img src="https://other.test/d.png" alt="photo"></picture>',
  ].join("\n\n");
  const { container, rerender } = render(<Markdown enableRemoteImages={false}>{source}</Markdown>);
  const urls = (selector: string, attribute: string) =>
    [...container.querySelectorAll(selector)].map((el) => el.getAttribute(attribute));

  expect(urls("img", "src")).toEqual(["/local.png"]);
  expect(container.querySelector("source")).toBeNull();
  expect(urls("a", "href")).toEqual([
    "https://other.test/a.png",
    "//other.test/b.png",
    "https://other.test/page",
    "https://other.test/d.png",
  ]);
  expect(container).toHaveTextContent("chart");
  expect(container.querySelector("a a")).toBeNull();

  rerender(<Markdown>{source}</Markdown>);
  expect(container.querySelectorAll("img")).toHaveLength(5);
});
