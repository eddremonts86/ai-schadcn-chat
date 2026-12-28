// React-specific hooks. JSX lives in components/chat/ChatProvider.tsx
// and is re-exported here for the `@edd_remonts/ai-schadcn-chat/hooks` entry.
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
export { useLabels } from "./useLabels.js";
