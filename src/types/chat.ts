// Core types for the ai-schadcn-chat package.
// Type-only imports: nothing here pulls React into the runtime, so the engine
// still works in SSR, edge or test stubs.

import type { ReactNode } from "react";
import type { MarkdownComponents } from "@tanstack/markdown/react";

export type { MarkdownComponents };
import type { ChatLabels } from "../labels/en.js";

export type Role = "system" | "user" | "assistant" | "tool";

export type ProviderKind =
  /** Native Anthropic Messages API (https://docs.anthropic.com) */
  | "anthropic"
  /** Native OpenAI Chat Completions API (https://platform.openai.com) */
  | "openai"
  /** Anything that speaks the OpenAI Chat Completions protocol (OpenRouter, MiniMax, Together, Groq, vLLM, Ollama /openai, etc.) */
  | "openai-compatible"
  /** Chrome built-in on-device model (Prompt API / Gemini Nano). No network, no API key — runs locally in Chrome 138+. */
  | "chrome-builtin";

export interface ApiCredentials {
  /** Bearer token sent in the Authorization header. For MiniMax use the dedicated MINIMAX_API_KEY. */
  apiKey: string;
  /** Optional secondary key (some gateways accept x-api-key + Authorization). */
  secondaryKey?: string;
  secondaryKeyHeader?: string;
}

export interface ProviderConfig {
  kind: ProviderKind;
  /** Base URL of the API. The package appends the path itself (e.g. /v1/messages or /v1/chat/completions). */
  baseUrl: string;
  /** Defaults to Authorization: Bearer <key>. Override to use x-api-key, custom header, etc. */
  authHeader?: "bearer" | "x-api-key" | { name: string; prefix?: string };
  credentials: ApiCredentials;
  /** Optional organization / project headers. */
  organization?: string;
  project?: string;
  /** Optional default headers merged into every request. */
  defaultHeaders?: Record<string, string>;
  /** Path appended to baseUrl for chat completions. Override when proxying. */
  chatPath?: string;
}

export interface ModelDescriptor {
  /** Provider-specific model id (claude-sonnet-4-5, gpt-4o, MiniMax-M2, etc.) */
  id: string;
  /** Display label shown in the UI. Defaults to id. */
  label?: string;
  /** Context window in tokens. Informative: `ChatConfig.maxContextTokens` is the limit the engine applies. */
  contextWindow?: number;
  /** True for models that can read images / pdf attachments. */
  vision?: boolean;
  /** True for models that accept tool / function calling. */
  tools?: boolean;
  /** Max tokens the model can produce in a single turn. */
  maxOutput?: number;
  /** Provider kind override. Defaults to the provider defined in ChatConfig.provider.kind. */
  provider?: ProviderKind;
  /** Extra model-specific headers (x-title etc.). */
  headers?: Record<string, string>;
}

export interface PersonalityConfig {
  /** Short name displayed in the UI (e.g. "Edd's coding buddy"). */
  name?: string;
  /** Visible avatar URL or icon name. */
  avatar?: string;
  /** Tone presets users can pick. */
  tone?:
    | "friendly"
    | "professional"
    | "casual"
    | "concise"
    | "playful"
    | "academic"
    | "sarcastic"
    | string;
  /** Free-form tone override appended to the system prompt. */
  customTone?: string;
  /** Locale for responses ("en", "es", "fr-CA", etc.). */
  locale?: string;
}

export interface PromptDocument {
  /** Unique id. */
  id: string;
  /** Display name in the docs picker. */
  name: string;
  /** Description shown as tooltip / helper text. */
  description?: string;
  /** Whether to inject this doc on every turn. */
  alwaysOn?: boolean;
  /** Markdown / plain-text body. */
  body: string;
}

export interface ToolDefinition {
  name: string;
  description: string;
  /** JSON Schema for the tool parameters. */
  parameters: Record<string, unknown>;
  /** Optional runtime handler. Returned values become the tool message. */
  handler?: (args: Record<string, unknown>, ctx: ToolCallContext) => Promise<unknown> | unknown;
}

export interface ToolCallContext {
  signal?: AbortSignal;
  conversationId?: string;
}

export interface ChatConfig {
  provider: ProviderConfig;
  model: ModelDescriptor;
  /** Master system prompt. Injected before any document. */
  systemPrompt: string;
  /** Extra context documents the model can pull from (linked as additional system messages). */
  documents?: PromptDocument[];
  personality?: PersonalityConfig;
  /** Hard cap on tokens we will feed back into the API. Older messages are dropped (sliding window). */
  maxContextTokens?: number;
  /** Sampling. */
  temperature?: number;
  topP?: number;
  /** Anthropic extended thinking. */
  thinking?: { enabled: boolean; budgetTokens?: number };
  /** Stop sequences sent to the API. */
  stopSequences?: string[];
  /** Retry policy for transient errors (429/5xx/network). */
  retry?: { attempts?: number; initialDelayMs?: number; maxDelayMs?: number };
  /** When true, persist conversations to localStorage under this key. */
  persistKey?: string | false;
  /** Customize UI text & behavior. Every field is optional; sensible defaults ship. */
  ui?: UiConfig;
  /** User-defined tools. */
  tools?: ToolDefinition[];
  /** Optional callback fired after each successful response. */
  onResponse?: (msg: ChatMessage, ctx: { conversationId: string }) => void;
  /** Optional callback fired on every error (network, parse, abort, tool). */
  onError?: (err: ChatError, ctx: { conversationId: string }) => void;
}

export interface TypesetConfig {
  /**
   * Master switch. Defaults to `true` when the block is present. Set to `false`
   * to opt a single chat out of typeset styling and fall back to `ai-prose`.
   */
  enabled?: boolean;
  /**
   * Which preset class to apply alongside the base `.typeset`. The CSS that
   * ships with the package defines `typeset-chat`, `typeset-docs`,
   * `typeset-reading`, `typeset-compact`, `typeset-large`. `"default"` means
   * "no preset, just the base container".
   */
  preset?: TypesetPreset;
  /** Override `--typeset-size` (base text size). Any CSS length. */
  size?: string;
  /** Override `--typeset-leading` (line-height multiplier). Unitless number. */
  leading?: number;
  /** Override `--typeset-flow` (space between blocks). Any CSS length. */
  flow?: string;
  /** Override the body font family inside markdown. Any CSS font-family value. */
  fontBody?: string;
  /** Override the heading font family inside markdown. */
  fontHeading?: string;
  /** Override the monospace font family inside code blocks. */
  fontMono?: string;
}

export type TypesetPreset =
  | "default"
  | "chat"
  | "docs"
  | "reading"
  | "compact"
  | "large";

export interface UiConfig {
  title?: string;
  subtitle?: string;
  placeholder?: string;
  /** Replaces the welcome screen of an empty chat. */
  emptyState?: ReactNode;
  /**
   * Markdown styling preset + overrides from [shadcn/typeset](https://ui.shadcn.com/docs/typeset).
   * When set, the assistant's markdown renders through `.typeset` with the chosen preset
   * and any rhythm overrides you supply. When undefined or `enabled === false`, the
   * package falls back to its built-in `ai-prose` styling so existing consumers see
   * no change.
   */
  typeset?: TypesetConfig;
  /**
   * UI texts. Anything left out stays in English. Import a full set
   * (`labelsEs`, `labelsDa`) or pass only the ones you want to change. Define
   * the object outside the component so it keeps its identity.
   */
  labels?: Partial<ChatLabels>;
  /** BCP 47 tag for dates, numbers and dictation, e.g. "es" or "da". Defaults to the browser's. */
  locale?: string;
  /** Headline shown on the welcome screen (defaults to a greeting). */
  greeting?: string;
  /** Quick-start prompt chips shown on the empty welcome screen. */
  suggestions?: string[];
  showModelSelector?: boolean;
  showDocumentPicker?: boolean;
  showToolCalls?: boolean;
  /** Tokens and tokens per second under each reply. Defaults to true. */
  showTokenCount?: boolean;
  showTimestamps?: boolean;
  enableFileUpload?: boolean;
  enableVoiceInput?: boolean;
  /** Render replies as Markdown. When false they show as plain text. Defaults to true. */
  enableMarkdown?: boolean;
  /**
   * Load images that replies link to on other sites. When false they show as
   * links, so nothing is requested until the reader opens one. Defaults to true.
   */
  enableRemoteImages?: boolean;
  /** Your own components for Markdown elements, e.g. `{ a: MyLink }`. Define it outside the component. */
  markdownComponents?: MarkdownComponents;
  enableCodeHighlight?: boolean;
  enableCopyButtons?: boolean;
  enableMessageActions?: boolean;
  enableConversationHistory?: boolean;
  enableRegenerate?: boolean;
  /**
   * Whether each message exposes an "edit and resend" action. Defaults to true
   * to match the catalog; flip off to hide the button in the per-message
   * overflow menu.
   */
  enableEditAndResend?: boolean;
  maxFileSizeMb?: number;
  acceptedFileTypes?: string[];
  /**
   * "system" (default) follows the page. "dark" and "light" fix the panel by
   * putting that class on it, so they use the tokens your CSS defines under
   * `.dark` and `.light`. Menus and dialogs keep the theme of the page.
   */
  theme?: "light" | "dark" | "system";
  /** Light/dark switch in the header, which changes the whole page. Defaults to true, or false when `theme` is fixed. */
  showThemeToggle?: boolean;
  /** Any CSS color. Replaces `--primary` inside the panel. */
  accentColor?: string;
  fontFamily?: string;
  /** Space between messages and inside the bubbles. Defaults to "comfortable". */
  density?: "compact" | "comfortable" | "spacious";
  // The options below have a matching `ChatPanel` prop, which wins over them.
  layout?: ChatLayout;
  /** Number = pixels, string = any CSS length. */
  height?: number | string;
  /** Number = pixels, string = any CSS length. */
  width?: number | string;
  /** Corner of the `floating` layout. Defaults to "bottom-right". */
  position?: ChatPosition;
  className?: string;
  /**
   * Replaces the render of each message. Call `defaultRender()` for the ones
   * you want to keep or wrap. Define it outside the component.
   */
  renderMessage?: (message: ChatMessage, defaultRender: () => ReactNode) => ReactNode;
  renderHeader?: () => ReactNode;
  /** Rendered above the composer. */
  renderFooter?: () => ReactNode;
}

export type ChatLayout = "panel" | "floating" | "fullpage";
export type ChatPosition = "bottom-right" | "bottom-left" | "top-right" | "top-left";

export type MessageStatus =
  | "pending"
  | "streaming"
  | "complete"
  | "error"
  | "aborted";

export interface AttachmentMeta {
  id: string;
  name: string;
  mimeType: string;
  /** Optional short alias for mimeType used by some components. */
  mime?: string;
  size: number;
  /** Inline base64. Use only for small files; large files should be uploaded externally and stored as URL. */
  dataUrl?: string;
  url?: string;
  /** Optional extracted text (for .txt/.md/.csv). */
  text?: string;
}

/**
 * A saved, switchable assistant configuration. Applying an agent updates the
 * chat's system prompt, personality, and starter suggestions in one shot.
 * Built-in agents ship with the package and are read-only; user agents are
 * persisted to localStorage and fully editable.
 */
export interface Agent {
  id: string;
  name: string;
  description?: string;
  /** Emoji shown as the agent's mark (e.g. "🤖"). */
  icon?: string;
  systemPrompt: string;
  tone?: PersonalityConfig["tone"];
  locale?: string;
  /** Quick-start prompt chips shown on the welcome screen for this agent. */
  suggestions?: string[];
  /** Built-ins cannot be edited or deleted (only duplicated). */
  builtIn?: boolean;
}

/**
 * A saved LLM provider profile: connection details (kind, base URL, key) plus
 * the list of models it exposes. Used by the provider manager to CRUD and
 * switch providers/models at runtime. Persisted to localStorage.
 */
export interface ProviderProfile {
  id: string;
  name: string;
  /** Emoji mark shown in the picker. */
  icon?: string;
  kind: ProviderKind;
  baseUrl: string;
  apiKey: string;
  /** Defaults to "x-api-key" for anthropic, "bearer" otherwise. */
  authHeader?: ProviderConfig["authHeader"];
  /** Models this provider exposes in the switcher. */
  models: ModelDescriptor[];
}

/** Lightweight conversation descriptor for history menus. */
export interface ConversationMeta {
  id: string;
  title: string;
  updatedAt: number;
  messageCount: number;
}

export interface ToolCallRecord {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
  result?: unknown;
  error?: string;
  status: "running" | "complete" | "error";
}

export interface ChatMessage {
  id: string;
  role: Role;
  content: string;
  /** Per-message attachments (only for user messages by default). */
  attachments?: AttachmentMeta[];
  /** Tool calls made by the assistant in this turn. */
  toolCalls?: ToolCallRecord[];
  createdAt: number;
  status: MessageStatus;
  /** Chain-of-thought / reasoning emitted before the final answer (assistant). */
  reasoning?: string;
  /** When the first token arrived (ms epoch) — used for tok/sec. */
  startedAt?: number;
  /** When generation finished (ms epoch). */
  completedAt?: number;
  /** Token usage reported by the API for this message (assistant only). */
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
  /** Optional model id used to produce this message. */
  model?: string;
  /** Error payload when status === 'error'. */
  error?: ChatError;
  /** Optional tool-call id when role === 'tool'. */
  toolCallId?: string;
  /** Optional tool name when role === 'tool'. */
  name?: string;
}

export interface ChatError {
  code:
    | "network"
    | "aborted"
    | "rate_limit"
    | "auth"
    | "bad_request"
    | "server"
    | "parse"
    | "tool"
    | "context_overflow"
    | "unknown";
  message: string;
  status?: number;
  retryable?: boolean;
  cause?: unknown;
}

export interface ChatRequest {
  messages: ChatMessage[];
  signal?: AbortSignal;
}

export interface ChatResponseChunk {
  /** Incremental text. */
  delta?: string;
  /** Tool call delta. */
  toolCall?: { id: string; name: string; arguments: string };
  /** Reason the stream finished. */
  finishReason?: "stop" | "length" | "tool_calls" | "content_filter" | "error";
  /** Final usage (anthropic emits this on the last event). */
  usage?: ChatMessage["usage"];
  /** Model used. */
  model?: string;
  /** Optional error that ended the stream. */
  error?: ChatError;
}

export interface ProviderAdapter {
  readonly kind: ProviderKind;
  stream(req: ChatRequest, cfg: ChatConfig): AsyncIterable<ChatResponseChunk>;
  abort(): void;
}