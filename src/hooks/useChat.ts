/**
 * Public React hooks. Re-exports from the JSX provider file so consumers
 * import a single entry point: `import { useChat } from "@edd_remonts/ai-schadcn-chat/hooks"`.
 */
export {
  ChatProvider,
  useChat,
  useOptionalChat,
  useChatSettings,
  useOptionalChatSettings,
  defaultConfig,
  type ChatProviderProps,
  type ChatContextValue,
  type ChatSettingsValue,
} from "../components/chat/ChatProvider.js";