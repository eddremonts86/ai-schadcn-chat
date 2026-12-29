import type {
  AttachmentMeta,
  ChatConfig,
  ChatError,
  ChatMessage,
  ConversationMeta,
  ProviderAdapter,
  Role,
  ToolCallRecord,
  ToolDefinition,
} from "../types/chat.js";
import { createProvider } from "../providers/index.js";
import {
  estimateTokens,
  sleep,
  toError,
  trimMessagesByTokens,
  uid,
} from "./utils.js";
import { filesToAttachments, serializeUserContent } from "./attachments.js";
import {
  adoptSharedConversations,
  deleteConversation as deletePersistedConversation,
  listConversations as listPersistedConversations,
  loadConversation,
  saveConversation,
  trimPersisted,
} from "./persistence.js";
import { toChatError } from "../providers/base.js";

/**
 * Public, framework-agnostic chat engine. Wraps a streaming ProviderAdapter
 * and exposes a subscribe-based API for any UI framework (React/Vue/Solid).
 *
 * - Conversations have a stable id; switching ids swaps the active buffer
 * - messages stream incrementally; partial content is observable mid-flight
 * - tool calls are dispatched through user-supplied handlers when present
 * - persistence is opt-in via `cfg.persistKey`
 */
export class ChatEngine {
  private config: ChatConfig;
  private provider: ProviderAdapter;
  private listeners = new Set<() => void>();
  private conversations = new Map<string, ConversationState>();
  private activeId: string;
  /** The last `persistKey` in use, kept while persistence is off. */
  private historyKey: string | undefined;

  constructor(config: ChatConfig, initialConversationId?: string) {
    this.config = config;
    this.provider = createProvider(config);
    this.activeId = initialConversationId ?? uid("conv");
    if (this.config.persistKey) {
      // Restore active conversation if it was persisted with the same key prefix.
      // For now: restore the active id if it exists.
      this.historyKey = this.config.persistKey;
      adoptSharedConversations(this.config.persistKey);
      const persisted = loadConversation(this.activeId, this.config.persistKey);
      if (persisted) {
        this.conversations.set(this.activeId, {
          id: this.activeId,
          messages: persisted.messages,
        });
      } else {
        this.conversations.set(this.activeId, { id: this.activeId, messages: [] });
      }
    } else {
      this.conversations.set(this.activeId, { id: this.activeId, messages: [] });
    }
  }

  public getConfig(): ChatConfig {
    return this.config;
  }

  public updateConfig(partial: Partial<ChatConfig>): void;
  public updateConfig(updater: (current: ChatConfig) => Partial<ChatConfig>): void;
  public updateConfig(
    arg: Partial<ChatConfig> | ((current: ChatConfig) => Partial<ChatConfig>),
  ): void {
    const partial =
      typeof arg === "function" ? arg(this.config) : arg;
    this.config = { ...this.config, ...partial };
    const { persistKey } = this.config;
    if (persistKey && persistKey !== this.historyKey) {
      adoptSharedConversations(persistKey);
      // Another key is another history, for example that of another user.
      if (this.historyKey) {
        this.provider.abort();
        this.conversations.clear();
        this.activeId = uid("conv");
        this.conversations.set(this.activeId, { id: this.activeId, messages: [] });
      }
      this.historyKey = persistKey;
    }
    if (partial.provider || partial.model) {
      this.provider = createProvider(this.config);
    }
    this.emit();
  }

  public getActiveConversationId(): string {
    return this.activeId;
  }

  /** How many tool calls are running in the active conversation. */
  public getActiveToolCallCount(): number {
    const messages = this.conversations.get(this.activeId)?.messages ?? [];
    return messages
      .flatMap((m) => m.toolCalls ?? [])
      .filter((tc) => tc.status === "running").length;
  }

  public setActiveConversationId(id: string): void {
    if (!this.conversations.has(id)) {
      // Hydrate from persistence when switching to a stored conversation
      // that isn't in memory yet; otherwise start a fresh empty one.
      const persisted = this.config.persistKey
        ? loadConversation(id, this.config.persistKey)
        : null;
      this.conversations.set(id, { id, messages: persisted?.messages ?? [] });
    }
    this.activeId = id;
    this.emit();
  }

  public listConversationIds(): string[] {
    return Array.from(this.conversations.keys());
  }

  /**
   * Rich conversation list for history menus: a title (first user message),
   * last-updated timestamp, and message count. Merges in-memory conversations
   * with persisted ones (persisted wins for title/timestamp). Sorted newest
   * first; the active conversation is always present.
   */
  public listConversationsMeta(): ConversationMeta[] {
    const metas = new Map<string, ConversationMeta>();
    for (const conv of this.conversations.values()) {
      metas.set(conv.id, {
        id: conv.id,
        title: deriveTitle(conv.messages),
        updatedAt: 0,
        messageCount: conv.messages.length,
      });
    }
    if (this.config.persistKey) {
      for (const p of listPersistedConversations(this.config.persistKey)) {
        const existing = metas.get(p.id);
        metas.set(p.id, {
          id: p.id,
          // Older versions stored the English placeholder as the title.
          title: (p.title === "New chat" ? "" : p.title) || existing?.title || "",
          updatedAt: p.updatedAt,
          messageCount: p.messages.length,
        });
      }
    }
    return Array.from(metas.values()).sort((a, b) => b.updatedAt - a.updatedAt);
  }

  public getMessages(): ChatMessage[] {
    return this.conversations.get(this.activeId)?.messages ?? [];
  }

  /**
   * Returns a shallow copy of the active conversation's messages,
   * cached between `emit()` calls and only rebuilt when the engine
   * signals a real change.
   *
   * Why this exists: React bindings consume this via `useSyncExternalStore`,
   * which bails out when the snapshot reference is identical to the
   * previous one (that's the contract). Because we mutate `messages`
   * in place (`push`, etc.) the underlying array reference never changes
   * — so the user bubble would never render. The fix is to cache a fresh
   * copy between `emit()` calls and invalidate the cache when something
   * actually changes. Returning a NEW array on every call would itself
   * infinite-loop the snapshot.
   */
  private snapshotCache: ChatMessage[] = [];
  private snapshotDirty = true;
  /** Last copy handed out per message, so unchanged ones keep their identity. */
  private messageCopies = new WeakMap<ChatMessage, ChatMessage>();

  public getMessagesSnapshot(): ChatMessage[] {
    if (this.snapshotDirty) {
      const msgs = this.conversations.get(this.activeId)?.messages;
      // A streaming message is mutated in place. Copying only the messages that
      // changed lets the UI skip every other one by comparing references.
      this.snapshotCache = (msgs ?? []).map((m) => {
        const previous = this.messageCopies.get(m);
        if (previous && sameFields(previous, m)) return previous;
        const copy = { ...m };
        this.messageCopies.set(m, copy);
        return copy;
      });
      this.snapshotDirty = false;
    }
    return this.snapshotCache;
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private pendingEmit: ReturnType<typeof setTimeout> | undefined;

  /**
   * For tokens: a provider can send many per frame, and rendering each one
   * blocks the page. A timer, because hidden tabs get no animation frames.
   */
  private emitSoon(): void {
    this.pendingEmit ??= setTimeout(() => this.emit(), 16);
  }

  private emit(): void {
    clearTimeout(this.pendingEmit);
    this.pendingEmit = undefined;
    this.snapshotDirty = true;
    for (const l of this.listeners) l();
  }

  private saveFailed = false;

  /** A reply can end after the reader left its conversation, so callers say which one to save. */
  private persist(conv = this.conversations.get(this.activeId)): void {
    if (!this.config.persistKey) return;
    // Deleted or cleared in the meantime: saving would bring it back.
    if (!conv || this.conversations.get(conv.id) !== conv) return;
    const first = conv.messages.find((m) => m.role === "user");
    const title = first ? truncate(first.content.replace(/[\n\r]+/g, " "), 60) : "";
    const saved = saveConversation(
      trimPersisted({
        id: conv.id,
        title,
        messages: conv.messages,
        updatedAt: Date.now(),
        config: { model: this.config.model.id, temperature: this.config.temperature },
      }),
      this.config.persistKey,
    );
    // Once per problem, not on every message.
    if (!saved && !this.saveFailed) {
      this.config.onError?.(
        {
          code: "unknown",
          message: "The conversation could not be saved: the browser's storage is full or blocked.",
          retryable: false,
        },
        { conversationId: conv.id },
      );
    }
    this.saveFailed = !saved;
  }

  /**
   * Public: stop the currently streaming response, if any.
   */
  public abort(): void {
    this.provider.abort();
  }

  /**
   * Public: clear the active conversation.
   */
  public clear(): void {
    this.conversations.set(this.activeId, { id: this.activeId, messages: [] });
    this.persist();
    this.emit();
  }

  /**
   * Public: switch the active conversation (creates it if missing).
   */
  public newConversation(): string {
    const id = uid("conv");
    this.conversations.set(id, { id, messages: [] });
    this.activeId = id;
    this.persist();
    this.emit();
    return id;
  }

  /** Public: remove a single message from the active conversation. */
  public deleteMessage(messageId: string): void {
    const conv = this.conversations.get(this.activeId);
    if (!conv) return;
    conv.messages = conv.messages.filter((m) => m.id !== messageId);
    this.persist();
    this.emit();
  }

  public deleteConversation(id: string): void {
    this.conversations.delete(id);
    if (this.config.persistKey) deletePersistedConversation(id, this.config.persistKey);
    if (this.activeId === id) {
      const next = this.conversations.keys().next().value;
      this.activeId = next ?? uid("conv");
      if (!next) this.conversations.set(this.activeId, { id: this.activeId, messages: [] });
    }
    this.emit();
  }

  /**
   * Public: edit a previous user message and re-run the assistant from there.
   * Truncates all messages after `messageId` and triggers a new completion.
   */
  public async editAndResend(messageId: string, newContent: string): Promise<void> {
    const conv = this.conversations.get(this.activeId);
    if (!conv) return;
    const idx = conv.messages.findIndex((m) => m.id === messageId);
    if (idx < 0 || conv.messages[idx].role !== "user") return;
    conv.messages[idx] = { ...conv.messages[idx], content: newContent, status: "complete" };
    conv.messages = conv.messages.slice(0, idx + 1);
    this.emit();
    this.persist();
    await this.runCompletion();
  }

  /**
   * Public: re-run the assistant for the most recent user turn.
   */
  public async regenerate(): Promise<void> {
    const conv = this.conversations.get(this.activeId);
    if (!conv) return;
    // Drop the last assistant message (or error).
    for (let i = conv.messages.length - 1; i >= 0; i--) {
      if (conv.messages[i].role === "assistant") {
        conv.messages.splice(i, 1);
        break;
      }
      if (conv.messages[i].role === "user") break;
    }
    this.emit();
    this.persist();
    await this.runCompletion();
  }

  /**
   * Public: send a user message (optionally with attachments) and stream the
   * assistant reply.
   */
  public async sendUserMessage(text: string, attachments?: AttachmentMeta[]): Promise<void> {
    const conv = this.conversations.get(this.activeId);
    if (!conv) return;
    if (!text.trim() && !attachments?.length) return;

    const content = serializeUserContent(
      text,
      attachments,
      this.config.model.provider ?? this.config.provider.kind,
    );

    const userMsg: ChatMessage = {
      id: uid("msg"),
      role: "user",
      content,
      attachments,
      createdAt: Date.now(),
      status: "complete",
    };
    conv.messages.push(userMsg);
    this.emit();
    this.persist();

    await this.runCompletion();
  }

  /**
   * Public: send files (browser File objects) directly. Convenience wrapper
   * around sendUserMessage + filesToAttachments.
   */
  public async sendFiles(text: string, files: File[]): Promise<void> {
    const attachments = await filesToAttachments(files, this.config);
    return this.sendUserMessage(text, attachments);
  }

  /**
   * Internal: stream one assistant turn. Handles tool calls in a loop
   * (max 8 iterations to prevent infinite loops).
   */
  private async runCompletion(): Promise<void> {
    const conv = this.conversations.get(this.activeId);
    if (!conv) return;

    const assistantId = uid("msg");
    let assistantMsg: ChatMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      createdAt: Date.now(),
      status: "streaming",
    };
    conv.messages.push(assistantMsg);
    // Before the first token: this is what shows the typing dots and Stop.
    this.emit();

    const maxIter = 8;
    for (let iter = 0; iter < maxIter; iter++) {
      try {
        const { toolCalls, finalUsage, model } =
          await this.streamAssistantTurn(assistantMsg, conv);

        if (toolCalls.length > 0) {
          assistantMsg.status = "complete";
          assistantMsg.completedAt = Date.now();
          if (finalUsage) assistantMsg.usage = finalUsage;
          if (model) assistantMsg.model = model;
          // The results go right after the message that asked for them, which
          // is the order the APIs require, and the next turn answers them all.
          for (const tc of toolCalls) {
            conv.messages.push({
              id: uid("msg"),
              role: "tool",
              content: tc.error
                ? `Error: ${tc.error}`
                : typeof tc.result === "string"
                  ? tc.result
                  : JSON.stringify(tc.result ?? null),
              createdAt: Date.now(),
              status: "complete",
              toolCallId: tc.id,
              name: tc.name,
            });
          }
          if (iter < maxIter - 1) {
            assistantMsg = {
              id: uid("msg"),
              role: "assistant",
              content: "",
              createdAt: Date.now(),
              status: "streaming",
            };
            conv.messages.push(assistantMsg);
          }
          this.emit();
          this.persist(conv);
          continue;
        }

        // No calls left to answer, so the turn is over, also when the server
        // closes the stream without a finish reason.
        assistantMsg.status = "complete";
        assistantMsg.completedAt = Date.now();
        if (finalUsage) assistantMsg.usage = finalUsage;
        if (model) assistantMsg.model = model;
        break;
      } catch (err) {
        const ce = toChatError(err);
        assistantMsg.status = "error";
        assistantMsg.error = ce;
        this.config.onError?.(ce, { conversationId: conv.id });
        this.emit();
        this.persist(conv);
        return;
      }
    }

    this.config.onResponse?.(assistantMsg, { conversationId: conv.id });
    this.emit();
    this.persist(conv);
  }

  /**
   * Streams one assistant message. Returns:
   * - toolCalls: tool_use / tool_calls chunks collected during the stream
   * - finalUsage / model: usage & model metadata when available
   */
  private async streamAssistantTurn(
    assistantMsg: ChatMessage,
    conv: ConversationState,
  ): Promise<{
    toolCalls: ToolCallRecord[];
    finalUsage?: ChatMessage["usage"];
    model?: string;
  }> {
    const maxTokens = this.config.maxContextTokens ?? 32_000;
    const messages = trimMessagesByTokens(conv.messages, maxTokens);

    const collected = new Map<
      string,
      { id: string; name: string; raw: string }
    >();
    let buffer = "";
    let reasoningBuffer = "";
    let finalUsage: ChatMessage["usage"];
    let finalModel: string | undefined;

    const stream = this.provider.stream(
      {
        messages,
        signal: undefined,
      },
      this.config,
    );

    let lastError: ChatError | undefined;

    for await (const chunk of stream) {
      if (chunk.error) {
        lastError = chunk.error;
        // Not appended to `buffer`: the error travels on `message.error` and
        // the UI renders it as a card with the provider's own text behind
        // "Technical details". Writing it into the content as well showed it
        // twice, and left a bubble whose only content was "[error] ..." when
        // the failure arrived before any tokens.
        break;
      }
      if (chunk.model) finalModel = chunk.model;
      if (chunk.usage) finalUsage = chunk.usage;
      if (chunk.delta) {
        if (!assistantMsg.startedAt) assistantMsg.startedAt = Date.now();
        if (chunk.delta.startsWith("\u0000think:")) {
          reasoningBuffer += chunk.delta.slice("\u0000think:".length);
          assistantMsg.reasoning = reasoningBuffer;
        } else {
          buffer += chunk.delta;
          assistantMsg.content = buffer;
        }
        this.emitSoon();
      }
      if (chunk.toolCall) {
        const tc = collected.get(chunk.toolCall.id) ?? {
          id: chunk.toolCall.id,
          name: chunk.toolCall.name,
          raw: "",
        };
        if (chunk.toolCall.name) tc.name = chunk.toolCall.name;
        if (chunk.toolCall.arguments) tc.raw += chunk.toolCall.arguments;
        collected.set(chunk.toolCall.id, tc);
      }
    }

    // Persist incremental buffer onto the assistant message.
    assistantMsg.content = buffer;

    if (lastError) throw lastError;

    const toolCalls: ToolCallRecord[] = [...collected.values()].map((tc) => ({
      id: tc.id,
      name: tc.name,
      arguments: parseToolArguments(tc.raw),
      status: "running",
    }));
    // A new array each time, so the UI sees every change of status.
    const publish = () => {
      assistantMsg.toolCalls = [...toolCalls];
      this.emit();
    };
    if (toolCalls.length > 0) publish();
    for (const [i, tc] of toolCalls.entries()) {
      toolCalls[i] = { ...tc, ...(await this.runTool(tc, conv.id)) };
      publish();
    }

    return { toolCalls, finalUsage, model: finalModel };
  }

  private async runTool(
    tc: ToolCallRecord,
    conversationId: string,
  ): Promise<Pick<ToolCallRecord, "status" | "result" | "error">> {
    const handler = this.config.tools?.find((t) => t.name === tc.name)?.handler;
    if (!handler) {
      // Not an error: the model can still react to it.
      const message = `No handler registered for tool "${tc.name}".`;
      return { status: "complete", result: { ok: false, message } };
    }
    try {
      const result = await handler(tc.arguments, { conversationId });
      return { status: "complete", result };
    } catch (err) {
      const error = (err instanceof Error ? err.message : String(err)) || "Tool failed";
      return { status: "error", error };
    }
  }
}

function parseToolArguments(raw: string): Record<string, unknown> {
  if (!raw.trim()) return {};
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return { raw };
  }
}

interface ConversationState {
  id: string;
  messages: ChatMessage[];
}

function sameFields(a: ChatMessage, b: ChatMessage): boolean {
  const keys = Object.keys(b) as (keyof ChatMessage)[];
  return (
    keys.length === Object.keys(a).length && keys.every((k) => Object.is(a[k], b[k]))
  );
}

function truncate(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

/**
 * Derive a human title from the first user message (ignores JSON markers).
 * Empty when there is none: the UI shows its own "New chat" label.
 */
function deriveTitle(messages: ChatMessage[]): string {
  const first = messages.find((m) => m.role === "user");
  if (!first) return "";
  let content = first.content;
  if (content.startsWith("{")) {
    try {
      const parsed = JSON.parse(content) as {
        __type?: string;
        blocks?: { type?: string; text?: string }[];
      };
      if (parsed?.__type === "ai-chat-blocks") {
        content =
          parsed.blocks
            ?.map((b) => (b.type === "text" ? (b.text ?? "") : ""))
            .filter(Boolean)
            .join(" ") || "Attachment";
      }
    } catch {
      /* keep raw */
    }
  }
  return truncate(content.replace(/[\n\r]+/g, " ").trim(), 60);
}