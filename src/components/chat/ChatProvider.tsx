import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type {
  AttachmentMeta,
  ChatConfig,
  ChatMessage,
  ConversationMeta,
  UiConfig,
} from "../../types/chat.js";
import { ChatEngine as ChatEngineImpl } from "../../lib/chat-engine.js";
import { buildDefaultMiniMaxConfig } from "../../types/presets.js";

export interface ChatContextValue {
  engine: ChatEngineImpl;
  config: ChatConfig;
  /**
   * Update the active config. Two overloads:
   *   - `updateConfig(partial)` — shallow-merge partial into the current config.
   *   - `updateConfig(updater)` — functional form, receives the current
   *     config and returns the partial to merge. Use this when the partial
   *     needs to read the current config (avoids stale-closure bugs in
   *     long-lived form components).
   */
  updateConfig(partial: Partial<ChatConfig>): void;
  updateConfig(
    updater: (current: ChatConfig) => Partial<ChatConfig>,
  ): void;
  messages: ChatMessage[];
  isStreaming: boolean;
  conversationId: string;
  setConversationId: (id: string) => void;
  send: (text: string, attachments?: AttachmentMeta[]) => Promise<void>;
  sendFiles: (text: string, files: File[]) => Promise<void>;
  abort: () => void;
  regenerate: () => Promise<void>;
  editAndResend: (messageId: string, newContent: string) => Promise<void>;
  clear: () => void;
  newConversation: () => string;
  deleteMessage: (messageId: string) => void;
  deleteConversation: (id: string) => void;
  listConversations: () => string[];
  listConversationsMeta: () => ConversationMeta[];
  /** Count of in-flight tool calls for the active conversation. */
  getActiveToolCallCount: () => number;
}

const ChatContext = createContext<ChatContextValue | null>(null);
const ChatSettingsContext = createContext<ChatSettingsValue | null>(null);

export type ChatSettingsValue = Omit<ChatContextValue, "messages" | "isStreaming">;

export interface ChatProviderProps {
  config: ChatConfig;
  children: ReactNode;
}

/**
 * Mount a chat engine for the lifetime of the React subtree. Multiple
 * ChatProviders can coexist; each gets its own engine. The provider
 * uses useSyncExternalStore for concurrent-mode-safe subscriptions.
 */
export function ChatProvider(props: ChatProviderProps): ReactNode {
  const engineRef = useRef<ChatEngineImpl | null>(null);
  if (engineRef.current === null) {
    engineRef.current = new ChatEngineImpl(props.config);
  }

  // Whenever the `config` prop changes, sync it into the engine — from an
  // effect, not from render. `updateConfig` ends in `emit()`, which notifies
  // every useSyncExternalStore subscriber, so doing it during render updates
  // other components mid-render: React logs "Cannot update a component while
  // rendering a different component" and the store read can tear.
  //
  // Compared shallowly because callers routinely build the object inline or in
  // a useMemo, so the identity changes without the contents changing.
  const configRef = useRef<ChatConfig>(props.config);
  useEffect(() => {
    const previous = configRef.current;
    configRef.current = props.config;
    if (!shallowEqual(previous, props.config)) {
      engineRef.current!.updateConfig(props.config);
      return;
    }
    // `ui` syncs key by key: the user may have switched model or agent since,
    // and replacing the whole config would undo that.
    const ui = changedKeys(previous.ui ?? {}, props.config.ui ?? {});
    if (ui) engineRef.current!.updateConfig((c) => ({ ui: { ...c.ui, ...ui } }));
  }, [props.config]);

  // useSyncExternalStore requires the subscribe callback to be stable
  // across renders — otherwise React tears down + recreates the
  // subscription on every render and emits are lost. Memoize once
  // against the engineRef, which itself is stable for the provider's
  // lifetime.
  const subscribe = useCallback(
    (cb: () => void) => engineRef.current!.subscribe(cb),
    [],
  );
  const getMessages = useCallback(
    () => engineRef.current!.getMessagesSnapshot(),
    [],
  );
  const getConfigSnapshot = useCallback(
    () => engineRef.current!.getConfig(),
    [],
  );
  const getActiveConversationId = useCallback(
    () => engineRef.current!.getActiveConversationId(),
    [],
  );
  const getIsStreaming = useCallback(
    () =>
      engineRef.current!
        .getMessagesSnapshot()
        .some((m: ChatMessage) => m.status === "streaming"),
    [],
  );

  const messages = useSyncExternalStore(subscribe, getMessages, getMessages);
  const config = useSyncExternalStore(
    subscribe,
    getConfigSnapshot,
    getConfigSnapshot,
  );
  const conversationId = useSyncExternalStore(
    subscribe,
    getActiveConversationId,
    getActiveConversationId,
  );
  const isStreaming = useSyncExternalStore(
    subscribe,
    getIsStreaming,
    getIsStreaming,
  );

  const updateConfig = useCallback(
    (
      arg:
        | Partial<ChatConfig>
        | ((current: ChatConfig) => Partial<ChatConfig>),
    ) => {
      engineRef.current!.updateConfig(arg as never);
    },
    [],
  );

  const setConversationId = useCallback((id: string) => {
    engineRef.current!.setActiveConversationId(id);
  }, []);

  const send = useCallback(async (text: string, attachments?: AttachmentMeta[]) => {
    await engineRef.current!.sendUserMessage(text, attachments);
  }, []);

  const sendFiles = useCallback(async (text: string, files: File[]) => {
    await engineRef.current!.sendFiles(text, files);
  }, []);

  const abort = useCallback(() => engineRef.current!.abort(), []);
  const regenerate = useCallback(() => engineRef.current!.regenerate(), []);
  const editAndResend = useCallback(
    (id: string, content: string) => engineRef.current!.editAndResend(id, content),
    [],
  );
  const clear = useCallback(() => engineRef.current!.clear(), []);
  const newConversation = useCallback(() => engineRef.current!.newConversation(), []);
  const deleteMessage = useCallback((messageId: string) => {
    engineRef.current!.deleteMessage(messageId);
  }, []);
  const deleteConversation = useCallback((id: string) => {
    engineRef.current!.deleteConversation(id);
  }, []);
  const listConversations = useCallback(() => engineRef.current!.listConversationIds(), []);
  const listConversationsMeta = useCallback(
    () => engineRef.current!.listConversationsMeta(),
    [],
  );
  const getActiveToolCallCount = useCallback(
    () => engineRef.current!.getActiveToolCallCount(),
    [],
  );

  // Everything except the messages. It keeps its identity while a reply
  // streams, so what reads it does not re-render on every token.
  const settings = useMemo<ChatSettingsValue>(
    () => ({
      engine: engineRef.current!,
      config,
      updateConfig,
      conversationId,
      setConversationId,
      send,
      sendFiles,
      abort,
      regenerate,
      editAndResend,
      clear,
      newConversation,
      deleteMessage,
      deleteConversation,
      listConversations,
      listConversationsMeta,
      getActiveToolCallCount,
    }),
    [
      config,
      conversationId,
      updateConfig,
      setConversationId,
      send,
      sendFiles,
      abort,
      regenerate,
      editAndResend,
      clear,
      newConversation,
      deleteMessage,
      deleteConversation,
      listConversations,
      listConversationsMeta,
      getActiveToolCallCount,
    ],
  );

  const value = useMemo<ChatContextValue>(
    () => ({ ...settings, messages, isStreaming }),
    [settings, messages, isStreaming],
  );

  return (
    <ChatSettingsContext.Provider value={settings}>
      <ChatContext.Provider value={value}>{props.children}</ChatContext.Provider>
    </ChatSettingsContext.Provider>
  );
}

/**
 * `useChat()` without `messages` and `isStreaming`. Use it in components that
 * do not show the messages, so a streaming reply does not re-render them.
 */
export function useChatSettings(): ChatSettingsValue {
  const value = useContext(ChatSettingsContext);
  if (!value) {
    throw new Error("useChatSettings must be used inside <ChatProvider>");
  }
  return value;
}

/** Variant of useChatSettings that returns null outside a provider. */
export function useOptionalChatSettings(): ChatSettingsValue | null {
  return useContext(ChatSettingsContext);
}

/**
 * Hook to access the chat engine. Throws when used outside a ChatProvider.
 */
export function useChat(): ChatContextValue {
  const value = useContext(ChatContext);
  if (!value) {
    throw new Error("useChat must be used inside <ChatProvider>");
  }
  return value;
}

/**
 * Variant of useChat that returns null instead of throwing. Use in
 * components that may render both inside and outside a provider.
 */
export function useOptionalChat(): ChatContextValue | null {
  return useContext(ChatContext);
}

/**
 * Default config helper for the MiniMax provider.
 */
export function defaultConfig(overrides: Partial<ChatConfig> = {}): ChatConfig {
  return buildDefaultMiniMaxConfig(overrides);
}

function shallowEqual(a: ChatConfig, b: ChatConfig): boolean {
  if (a === b) return true;
  if (a.model.id !== b.model.id) return false;
  if (a.provider.baseUrl !== b.provider.baseUrl) return false;
  if (a.provider.credentials.apiKey !== b.provider.credentials.apiKey) return false;
  if (a.systemPrompt !== b.systemPrompt) return false;
  if (a.temperature !== b.temperature) return false;
  if (a.persistKey !== b.persistKey) return false;
  return true;
}

/** Keys of `next` whose value differs from `prev`; removed keys come back as undefined. */
function changedKeys(prev: UiConfig, next: UiConfig): Partial<UiConfig> | null {
  const a = prev as Record<string, unknown>;
  const b = next as Record<string, unknown>;
  const changed = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(
    (key) => !sameValue(a[key], b[key]),
  );
  return changed.length > 0
    ? (Object.fromEntries(changed.map((key) => [key, b[key]])) as Partial<UiConfig>)
    : null;
}

/** Equality one level deep, enough for `labels`, `suggestions` and `typeset` built inline. */
function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  const x = a as Record<string, unknown>;
  const y = b as Record<string, unknown>;
  const keys = Object.keys(x);
  return (
    keys.length === Object.keys(y).length &&
    keys.every((key) => Object.is(x[key], y[key]))
  );
}
