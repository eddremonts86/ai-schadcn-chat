# ai-schadcn-chat

> A fully-featured, deeply configurable AI chat panel for React 18/19 — works with any Anthropic / OpenAI / OpenAI-compatible API (OpenRouter, MiniMax, Together, Groq, vLLM, Ollama, …).

[![npm version](https://img.shields.io/npm/v/@edd_remonts/ai-schadcn-chat.svg)](https://www.npmjs.com/package/@edd_remonts/ai-schadcn-chat)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

[Changelog](./CHANGELOG.md) · [Moving from 2.0 to 2.1](./docs/migration-2.1.md) · [Moving from 1.x to 2.0](./docs/migration-2.0.md) · [Moving from 0.3.x to 1.0](./docs/migration-1.0.md)

## Demo

The package ships with a full interactive demo at `demo/`. Build it
locally with:

```bash
pnpm install
pnpm exec vite --config demo/vite.config.ts build
# static output → demo/dist/
```

The demo builds from the source in `src/`, so it always shows the code of the checkout.

## Deployment

The demo ships as a static SPA. Two paths to get it to a host:

1. **Coolify (self-hosted PaaS on Hetzner VPS)** — `Dockerfile` and
   `docker-compose.prod.yml` at the repo root, ready to wire as a new
   Coolify application with `build_pack=dockerfile` and host
   `ai-chat.eduardoinerarte.dk`. A push to `main` triggers a rebuild
   via the Coolify GitHub webhook.
2. **Static host** (Nginx / Caddy / Cloudflare Pages / S3) — run the
   build command above, upload `demo/dist/` to the host, point
   `ai-chat.eduardoinerarte.dk` at it via wildcard DNS or a
   dedicated A record.

## Why ai-schadcn-chat

- **Three surfaces, one package** — drop in `<ChatPanel />` for an instant chat UI, compose `<ChatProvider />` + `<MessageList />` + `<ChatComposer />` for a custom layout, or use the framework-agnostic `ChatEngine` class without React at all.
- **Any provider** — native adapters for Anthropic and OpenAI, plus a generic OpenAI-compatible mode that works with OpenRouter, MiniMax, Together, Groq, vLLM, Ollama `/openai` endpoint, etc.
- **Built on shadcn/ui + Base UI** — looks and feels like the rest of the shadcn ecosystem. Tailwind theming carries over.
- **Tools / function calling** — register named tools with JSON-Schema parameters and async handlers; the engine dispatches calls and feeds results back to the model.
- **Streaming, persistence, retries** — incremental SSE streaming, automatic retry with exponential back-off for 429/5xx, opt-in `localStorage` persistence keyed by `persistKey`.
- **Markdown and code highlighting** — tables, task lists, footnotes and syntax-highlighted code with one-click copy, rendered with [TanStack Markdown](https://tanstack.com/markdown) and [TanStack Highlight](https://tanstack.com/highlight). HTML in replies is shown as text, except for a few formatting tags.

## Install

```bash
pnpm add @edd_remonts/ai-schadcn-chat
```

Peer deps: `react` ^18.3.0 || ^19.0.0, `react-dom` ^18.3.0 || ^19.0.0.

```bash
# if your bundler doesn't auto-install peers
pnpm add react react-dom
```

## Quick start

The chat uses your app's Tailwind and [shadcn/ui theme](https://ui.shadcn.com/docs/theming). With Tailwind 4, add one line to your main CSS file, after Tailwind:

```css
@import "tailwindcss";
@import "@edd_remonts/ai-schadcn-chat/tailwind.css";
```

It brings the chat's own styles and tells Tailwind to generate the classes the chat uses, which it does not look for inside `node_modules`. For Tailwind 3, see [Theming](#theming).

```tsx
import { ChatPanel, defaultConfig } from "@edd_remonts/ai-schadcn-chat";

export function App() {
  // defaultConfig() reads VITE_MINIMAX_API_KEY (or MINIMAX_API_KEY) from
  // both process.env and import.meta.env automatically.
  const config = defaultConfig({
    systemPrompt: "You are a concise coding assistant.",
    ui: { title: "Edd's coding buddy", placeholder: "Ask me anything…" },
  });
  return <ChatPanel config={config} />;
}
```

## Connect to MiniMax

`defaultConfig()` is pre-wired for [MiniMax](https://MiniMax.ai) via the OpenAI-compatible protocol. It reads these env vars at runtime from both `process.env` and `import.meta.env`:

| Variable            | Default                       | Purpose                                |
| ------------------- | ----------------------------- | -------------------------------------- |
| `MINIMAX_API_KEY`   | _(required)_                  | Bearer token sent on every request.    |
| `MINIMAX_BASE_URL`  | `https://api.MiniMax.chat/v1` | Override to use a proxy or gateway.    |
| `MINIMAX_MODEL`     | `MiniMax-M2`                  | Default model id surfaced in the UI.   |

Set them in a `.env` / `.env.local` file:

```bash
# .env.local
VITE_MINIMAX_API_KEY=sk-…
VITE_MINIMAX_BASE_URL=https://api.MiniMax.chat/v1
VITE_MINIMAX_MODEL=MiniMax-M2
```

> **Keys in the browser.** A `VITE_` variable ends up in the JavaScript that every visitor downloads. Use one for local work only. In a public app, point `baseUrl` to a route of your own server that adds the key.

In Next.js / non-Vite environments, drop the `VITE_` prefix (or expose them through your bundler of choice). The engine checks `process.env` first, then `import.meta.env`, so both runtimes work.

## Connect to OpenAI / Anthropic

Swap the `provider.kind` and supply your own API key:

```tsx
import { ChatPanel, defaultConfig } from "@edd_remonts/ai-schadcn-chat";

// OpenAI
const openai = defaultConfig({
  provider: {
    kind: "openai",
    baseUrl: "https://api.openai.com/v1",
    authHeader: "bearer",
    credentials: { apiKey: import.meta.env.VITE_OPENAI_API_KEY },
    chatPath: "/chat/completions",
  },
  model: { id: "gpt-4o", label: "GPT-4o", tools: true, vision: true, contextWindow: 128_000 },
});

// Anthropic (Claude)
const claude = defaultConfig({
  provider: {
    kind: "anthropic",
    baseUrl: "https://api.anthropic.com",
    authHeader: "x-api-key",
    credentials: {
      apiKey: import.meta.env.VITE_ANTHROPIC_API_KEY,
      secondaryKey: "2023-06-15", // sent as anthropic-version
      secondaryKeyHeader: "anthropic-version",
    },
    chatPath: "/v1/messages",
  },
  model: { id: "claude-sonnet-4-5", label: "Claude Sonnet 4.5", tools: true, vision: true, contextWindow: 200_000 },
});
```

Any OpenAI-compatible gateway (OpenRouter, Together, Groq, vLLM, Ollama `/openai`, …) just needs `kind: "openai-compatible"` plus the right `baseUrl`.

## Configuration

The full `ChatConfig` shape:

```ts
import type { ChatConfig } from "@edd_remonts/ai-schadcn-chat";

const config: ChatConfig = {
  provider: { /* see "Connect to …" above */ },
  model:    { id: "MiniMax-M2", tools: true, vision: false, contextWindow: 128_000, maxOutput: 8_192 },

  systemPrompt: "You are a helpful assistant.",   // master system prompt
  documents:    [/* optional PromptDocument[] — extra context */],

  personality:  { name: "Edd's coding buddy", tone: "concise", locale: "en" },

  maxContextTokens: 120_000,    // sliding window over older messages
  temperature:      0.7,
  topP:             1,
  thinking:         { enabled: true, budgetTokens: 4_000 }, // anthropic extended thinking
  stopSequences:    ["\n\nUSER:"],

  retry:           { attempts: 3, initialDelayMs: 800, maxDelayMs: 8_000 },
  persistKey:      "ai-schadcn-chat:default",   // or `false` to disable persistence

  ui:      { /* see below */ },
  tools:   [/* see "Tools / function calling" below */],

  onResponse: (msg, ctx) => console.log("got", msg, ctx.conversationId),
  onError:    (err, ctx) => console.error(err, ctx.conversationId),
};
```

## UI overrides

Every key is optional; sensible defaults ship.

| Key                          | Type                                  | Default              |
| ---------------------------- | ------------------------------------- | -------------------- |
| `title`                      | `string`                              | `"Chat"`             |
| `subtitle`                   | `string`                              | —                    |
| `placeholder`                | `string`                              | `"Ask anything…"`    |
| `labels`                     | `Partial<ChatLabels>`                 | English              |
| `locale`                     | `string` (BCP 47 tag)                 | browser              |
| `emptyState`                 | `ReactNode`                           | —                    |
| `showModelSelector`          | `boolean`                             | `true`               |
| `showDocumentPicker`         | `boolean`                             | `true`               |
| `showToolCalls`              | `boolean`                             | `true`               |
| `showTokenCount`             | `boolean`                             | `true`               |
| `showTimestamps`             | `boolean`                             | `true`               |
| `enableFileUpload`           | `boolean`                             | `true`               |
| `enableVoiceInput`           | `boolean`                             | `false`              |
| `enableMarkdown`             | `boolean`                             | `true`               |
| `enableRemoteImages`         | `boolean`                             | `true`               |
| `markdownComponents`         | `MarkdownComponents`                  | —                    |
| `enableCodeHighlight`        | `boolean`                             | `true`               |
| `enableCopyButtons`          | `boolean`                             | `true`               |
| `enableMessageActions`       | `boolean`                             | `true`               |
| `enableConversationHistory`  | `boolean`                             | `true`               |
| `enableRegenerate`           | `boolean`                             | `true`               |
| `enableEditAndResend`        | `boolean`                             | `true`               |
| `maxFileSizeMb`              | `number`                              | `10`                 |
| `acceptedFileTypes`          | `string[]`                            | images + pdf + text  |
| `theme`                      | `"light" \| "dark" \| "system"`       | `"system"`           |
| `showThemeToggle`            | `boolean`                             | `true` with `"system"` |
| `accentColor`                | `string` (CSS color)                  | —                    |
| `fontFamily`                 | `string` (CSS font-family)            | —                    |
| `density`                    | `"compact" \| "comfortable" \| "spacious"` | `"comfortable"` |
| `layout`                     | `"panel" \| "floating" \| "fullpage"` | `"panel"`            |
| `height` / `width`           | `number \| string`                    | —                    |
| `position`                   | `"bottom-right"` \| `"bottom-left"` \| `"top-right"` \| `"top-left"` | `"bottom-right"` |
| `className`                  | `string`                              | —                    |
| `renderMessage`              | `(msg, defaultRender) => ReactNode`   | —                    |
| `renderHeader`               | `() => ReactNode`                     | —                    |
| `renderFooter`               | `() => ReactNode`                     | —                    |

`layout`, `position`, `className`, `renderHeader` and `renderFooter` are also `ChatPanel` props. The prop wins when both are set.

## Theming

The chat has no palette of its own. It reads your shadcn/ui variables (`--background`, `--card`, `--primary`, `--muted-foreground`, `--border`, …), so it follows your theme and your `.dark` class. The variables must hold complete colors, as shadcn/ui writes them for Tailwind 4:

```css
:root {
  --primary: oklch(0.52 0.2 35); /* not "0.52 0.2 35" */
}
```

For one panel, use the options of `config.ui`:

- `accentColor` replaces `--primary` inside the panel and picks black or white text for it.
- `density` sets the space between messages and inside the bubbles.
- `fontFamily` applies to everything except code.
- `theme` is `"system"` by default: the panel follows the page. `"dark"` puts the `dark` class on the panel, so it uses your dark variables on a light page. `"light"` does the same with `light`, which needs variables under `.light` in your CSS. Menus and dialogs open outside the panel and keep the theme of the page.
- `showThemeToggle: false` hides the light/dark switch of the header. The switch changes the `dark` class of the whole page, so hide it if your app has its own.

These variables are optional. Set them in your CSS to change the rest:

| Variable | Used for |
| --- | --- |
| `--chat-code-bg`, `--chat-code-fg` | Code blocks |
| `--chat-success`, `--chat-warning` | Status dots and labels |
| `--primary-2` | Second color of the gradient |

Code colors use the `hljs-*` class names, so any highlight.js theme replaces the default one.

**Tailwind 3:** import `@edd_remonts/ai-schadcn-chat/styles.css` instead, add `./node_modules/@edd_remonts/ai-schadcn-chat/dist/**/*.js` to `content`, and define the colors from complete variables, for example `primary: "color-mix(in oklab, var(--primary) calc(<alpha-value> * 100%), transparent)"`.

## Accessibility

- A reply is announced to screen readers once, when it is complete, and not token by token.
- Every control has a name in the language of the chat and every form field has its label.
- Message actions appear on hover or keyboard focus, and are always visible on touch screens.
- Animations stop when the system asks for reduced motion.

Text contrast depends on your variables. The chat uses `--muted-foreground` without lowering its opacity, so it passes when that color passes on your background.

## Languages

Every fixed text in the UI comes from `ui.labels`. English is the default, and Spanish and Danish ship with the package:

```tsx
import { ChatPanel, labelsDa, labelsEs } from "@edd_remonts/ai-schadcn-chat";

const languages = {
  en: { locale: "en" },
  es: { locale: "es", labels: labelsEs },
  da: { locale: "da", labels: labelsDa },
};

<ChatPanel config={{ ...config, ui: { ...config.ui, ...languages[language] } }} />;
```

Changing the language updates the open chat; messages, the selected model and the text being typed stay as they are.

- `labels` is partial: pass only the texts you want to change, and the rest stay in English. To adjust a translation, spread it: `{ ...labelsEs, newChat: "Nueva consulta" }`.
- Define the object outside the component (or in a `useMemo`) so it keeps its identity between renders.
- Texts with data are functions, for example `tokens: (count) => string`. `ChatLabels` lists them all, so a full translation is checked by TypeScript.
- `locale` formats dates and numbers and sets the dictation language. `labels` does not set it.
- `ui.title`, `ui.placeholder`, `ui.greeting` and `ui.suggestions` still win over the matching label.
- `useLabels()` returns the active texts for your own components inside `<ChatProvider>`.

## Tools / function calling

Register named tools with a JSON-Schema for `parameters` and an async `handler`. The engine dispatches tool calls made by the model and feeds the result back as a `tool` message.

```tsx
import { defaultConfig } from "@edd_remonts/ai-schadcn-chat";

const config = defaultConfig({
  tools: [
    {
      name: "get_weather",
      description: "Return the current weather for a city.",
      parameters: {
        type: "object",
        properties: {
          city: { type: "string", description: "City name, e.g. 'Berlin'." },
          unit: { type: "string", enum: ["celsius", "fahrenheit"], default: "celsius" },
        },
        required: ["city"],
      },
      handler: async ({ city, unit }) => {
        const res = await fetch(`https://wttr.in/${city}?format=j1`);
        const data = await res.json();
        return { city, unit, temp: data.current_condition?.[0]?.temp_C };
      },
    },
  ],
});
```

## Customization

`ChatPanel` and the underlying `ChatComposer` accept render overrides:

```tsx
<ChatPanel
  config={config}
  renderHeader={() => <MyBranding />}
  renderFooter={() => <SafetyNotice />}
  renderSendButton={({ disabled, onClick }) => (
    <button onClick={onClick} disabled={disabled}>Send ➤</button>
  )}
/>
```

To change how messages look, use `renderMessage`. The second argument returns the default render, so you can wrap it or replace only some messages:

```tsx
// Outside the component, so it keeps its identity between renders.
const renderMessage = (msg, defaultRender) =>
  msg.role === "assistant" ? <MyCustomBubble content={msg.content} /> : defaultRender();

<ChatPanel config={{ ...config, ui: { ...config.ui, renderMessage } }} />;
```

To compose your own layout without `ChatPanel`:

```tsx
import { ChatProvider, ChatComposer, MessageList, TooltipProvider } from "@edd_remonts/ai-schadcn-chat";

<ChatProvider config={config}>
  <TooltipProvider>
    <div className="flex h-full flex-col">
      <MyCustomHeader />
      <MessageList />
      <ChatComposer renderSendButton={MySendButton} />
    </div>
  </TooltipProvider>
</ChatProvider>
```

## Custom Markdown components

`ui.markdownComponents` replaces the component of any Markdown element. It keeps the defaults for the rest:

```tsx
import type { MarkdownComponents } from "@edd_remonts/ai-schadcn-chat";

const markdownComponents: MarkdownComponents = {
  a: ({ href, children }) => <MyLink to={href}>{children}</MyLink>,
};

<ChatPanel config={{ ...config, ui: { ...config.ui, markdownComponents } }} />;
```

The standalone `<Markdown />` component takes the same object as `components`.

### What replies can contain

Tables, task lists, strikethrough, footnotes, nested lists, fenced code and links, also without brackets.

From HTML, `<br>`, `<details>` with `<summary>`, and `<b>`, `<strong>`, `<i>`, `<em>`, `<u>`, `<s>`, `<del>`, `<ins>`, `<mark>`, `<small>`, `<q>`, `<kbd>`, `<samp>`, `<var>`, `<sub>` and `<sup>`, all without their attributes. Any other tag shows as the text that it is.

Two forms of Markdown are not supported: headings underlined with `===` or `---` (use `#`) and code marked only by indentation (use a fence).

### Images in replies

A reply can link to an image on any site, and by default the browser loads it, which tells that site that the reader opened the chat. Set `ui.enableRemoteImages: false` to show those images as links instead. Images from your own site still load.

## Performance

- While a reply streams, only its own message renders again, so the cost of a token does not grow with the length of the chat.
- `useChat()` returns the messages, so a component that calls it renders on every token. If yours only needs the config or the actions, call `useChatSettings()`: it returns the same object without `messages` and `isStreaming`.
- The agent and provider managers load the first time they are opened.

## Persistence

Conversations are persisted to `localStorage` automatically when `persistKey` is set (default: `"ai-schadcn-chat:default"`). Pass `persistKey: false` to disable. Switching `persistKey` at runtime switches the storage namespace — handy for multi-user or multi-tenant apps.

## Development

```bash
pnpm install
pnpm demo            # the demo, on http://localhost:5173
pnpm typecheck && pnpm lint && pnpm test:unit
pnpm test:e2e        # opens the demo in a browser with simulated replies
```

To chat with a real model in the demo, create `demo/.env` (git-ignored) with `VITE_MINIMAX_API_KEY=sk-…`.

To release, set the version in `package.json`, describe it in `CHANGELOG.md` and publish a GitHub Release with the tag `v<version>`. That is what publishes to npm.

## Build

```bash
pnpm build           # tsc → vite build → scripts/postbuild.mjs
```

Output goes to `dist/`:

- `dist/index.js` / `dist/index.cjs` — main entry
- `dist/components/` — `ChatPanel`, `MessageList`, `ChatComposer`, UI primitives
- `dist/hooks/` — `ChatProvider`, `useChat`, `useOptionalChat`, `defaultConfig`
- `dist/providers/` — Anthropic, OpenAI, OpenAI-compatible adapters
- `dist/lib/` — `ChatEngine` + helpers
- `dist/types/` — pure types (framework-agnostic)
- `dist/styles.css` — the chat's own styles
- `dist/tailwind.css` — the same, plus the class list for Tailwind 4

`scripts/postbuild.mjs` rewrites `dist/package.json` to set `"type": "module"` and `"sideEffects": ["**/*.css"]` so consumer bundlers treat the CSS side-effect correctly under both ESM and CJS resolution.

## License

[MIT](./LICENSE) © 2026 Eduardo Inerarte (eddremonts86)