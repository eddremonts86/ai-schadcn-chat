import type { ChatMessage } from "../types/chat.js";

/** Up to 2.0.0 every chat stored its conversations here, whatever its `persistKey`. */
const SHARED_KEY = "ai-schadcn-chat";

const prefixFor = (persistKey: string) => `${persistKey}:conversation:`;

/** Every key of `localStorage` that starts with `prefix`. */
function keysWith(prefix: string): string[] {
  const storage = window.localStorage;
  return Array.from({ length: storage.length }, (_, i) => storage.key(i) ?? "").filter((key) =>
    key.startsWith(prefix),
  );
}

/**
 * Per-conversation persistence using `localStorage` by default.
 * The package intentionally avoids a hard dep on Indexeddb — the
 * persisted payload is small (messages + metadata) and localStorage
 * is available in every React 18/19 environment we target.
 *
 * Each `persistKey` has its own conversations. Without one, these functions use
 * the place that all chats shared up to 2.0.0.
 *
 * For SSR safety, all reads/writes are guarded behind a typeof window check.
 */
export interface PersistedConversation {
  id: string;
  title: string;
  messages: ChatMessage[];
  updatedAt: number;
  config?: { model?: string; temperature?: number };
}

export function loadConversation(
  id: string,
  persistKey = SHARED_KEY,
): PersistedConversation | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(prefixFor(persistKey) + id);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedConversation;
    if (!parsed?.messages) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** Returns false when the browser refused to save, for example because its storage is full. */
export function saveConversation(
  conv: PersistedConversation,
  persistKey = SHARED_KEY,
): boolean {
  if (typeof window === "undefined") return true;
  try {
    // Strip tool-call `result` payloads that may contain Functions or DOM nodes —
    // they're not JSON-serializable and would crash the save.
    const safeMessages = conv.messages.map((m) => ({
      ...m,
      toolCalls: (m.toolCalls ?? []).map((tc) => ({
        ...tc,
        result: tc.result instanceof Object ? safeClone(tc.result) : tc.result,
      })),
    }));
    window.localStorage.setItem(
      prefixFor(persistKey) + conv.id,
      JSON.stringify({ ...conv, messages: safeMessages }),
    );
    return true;
  } catch {
    // quota / privacy mode — the chat still works in memory.
    return false;
  }
}

export function listConversations(persistKey = SHARED_KEY): PersistedConversation[] {
  if (typeof window === "undefined") return [];
  const out: PersistedConversation[] = [];
  for (const key of keysWith(prefixFor(persistKey))) {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as PersistedConversation;
      if (parsed?.id) out.push(parsed);
    } catch {
      // skip corrupted entries
    }
  }
  return out.sort((a, b) => b.updatedAt - a.updatedAt);
}

export function deleteConversation(id: string, persistKey = SHARED_KEY): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(prefixFor(persistKey) + id);
  } catch {
    // ignore
  }
}

export function clearAllConversations(persistKey = SHARED_KEY): void {
  if (typeof window === "undefined") return;
  try {
    for (const key of keysWith(prefixFor(persistKey))) window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

/**
 * Moves the conversations saved up to 2.0.0 to `persistKey`. They do not say
 * which chat they came from, so the first chat to load keeps them all.
 */
export function adoptSharedConversations(persistKey: string): void {
  if (typeof window === "undefined" || persistKey === SHARED_KEY) return;
  try {
    const storage = window.localStorage;
    const shared = prefixFor(SHARED_KEY);
    for (const key of keysWith(shared)) {
      const value = storage.getItem(key);
      const target = prefixFor(persistKey) + key.slice(shared.length);
      if (value === null) continue;
      // Removed first: with the storage nearly full there is no room for both.
      storage.removeItem(key);
      try {
        if (storage.getItem(target) === null) storage.setItem(target, value);
      } catch (error) {
        storage.setItem(key, value);
        throw error;
      }
    }
  } catch {
    // No access or no room: what was not moved stays where it was.
  }
}

function safeClone(value: unknown): unknown {
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return undefined;
  }
}

/**
 * Trim persisted messages to a sane size to prevent runaway storage use.
 * 1000 messages × ~5KB each = 5MB, well within localStorage limits.
 */
export function trimPersisted(conv: PersistedConversation, max = 1000): PersistedConversation {
  if (conv.messages.length <= max) return conv;
  return {
    ...conv,
    messages: conv.messages.slice(-max),
  };
}