import { useMemo } from "react";
import { useOptionalChatSettings } from "../components/chat/ChatProvider.js";
import { labelsEn, type ChatLabels } from "../labels/en.js";
import type { Agent } from "../types/chat.js";

/** The active UI texts: `ui.labels` over the English defaults. */
export function useLabels(): ChatLabels {
  const overrides = useOptionalChatSettings()?.config.ui?.labels;
  return useMemo(
    () => (overrides ? { ...labelsEn, ...overrides } : labelsEn),
    [overrides],
  );
}

/** Built-in agents take their visible texts from the labels; user agents keep their own. */
export function localizeAgent(agent: Agent, l: ChatLabels): Agent {
  switch (agent.id) {
    case "builtin:general":
      return { ...agent, name: l.agentGeneralName, description: l.agentGeneralDescription, suggestions: l.agentGeneralSuggestions };
    case "builtin:coder":
      return { ...agent, name: l.agentCoderName, description: l.agentCoderDescription, suggestions: l.agentCoderSuggestions };
    case "builtin:writer":
      return { ...agent, name: l.agentWriterName, description: l.agentWriterDescription, suggestions: l.agentWriterSuggestions };
    default:
      return agent;
  }
}
