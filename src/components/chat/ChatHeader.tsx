/**
 * Chat header — brand mark, title/subtitle, and the control cluster
 * (personality, context documents, conversation history, theme toggle,
 * overflow). Rendered on a translucent, blurred bar that floats above the
 * message stream.
 */
import {
  Check,
  ChevronDown,
  FileText,
  History,
  MessageSquarePlus,
  MoreHorizontal,
  Plus,
  Settings2,
  Sparkles,
  Trash2,
  Wrench,
} from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useChat, useChatSettings } from "../../hooks/useChat.js";
import { localizeAgent, useLabels } from "../../hooks/useLabels.js";
import {
  getActiveAgentId,
  listAgents,
  setActiveAgentId,
} from "../../lib/agents.js";
import { Badge } from "../ui/badge.js";
import { Button } from "../ui/button.js";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu.js";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "../ui/tooltip.js";
import { ThemeToggle } from "./ThemeToggle.js";
import { cn } from "../../lib/utils.js";
import type { Agent, PromptDocument } from "../../types/chat.js";

/** Loaded the first time it is opened. */
const AgentManager = lazy(() =>
  import("./AgentManager.js").then((m) => ({ default: m.AgentManager })),
);

export interface ChatHeaderProps {
  className?: string;
}

export function ChatHeader({ className }: ChatHeaderProps) {
  const chat = useChatSettings();
  const cfg = chat.config;
  const ui = cfg.ui ?? {};
  const l = useLabels();
  const [agentsOpen, setAgentsOpen] = useState(false);
  const [docsOpen, setDocsOpen] = useState(false);
  const [managerOpen, setManagerOpen] = useState(false);
  const [managerLoaded, setManagerLoaded] = useState(false);
  const [managerCreate, setManagerCreate] = useState(false);
  const [activeAgentId, setActiveAgent] = useState<string | null>(() =>
    getActiveAgentId(),
  );

  const rawAgents = listAgents();
  const agents = rawAgents.map((a) => localizeAgent(a, l));
  const activeIndex = rawAgents.findIndex((a) => a.id === activeAgentId);
  const activeAgent =
    agents[activeIndex] ??
    agents.find(
      (a, i) =>
        a.name === cfg.personality?.name ||
        rawAgents[i].name === cfg.personality?.name,
    );

  // Applying a built-in agent copies its texts into `ui`. Translate that copy
  // when the labels change, unless the title has been changed since.
  const previousLabels = useRef(l);
  const activeId = activeAgent?.id;
  useEffect(() => {
    const before = previousLabels.current;
    previousLabels.current = l;
    if (before === l) return;
    const raw = listAgents().find((a) => a.id === activeId);
    if (!raw?.builtIn) return;
    const old = localizeAgent(raw, before);
    const next = localizeAgent(raw, l);
    chat.updateConfig((c) => ({
      ui: {
        ...c.ui,
        ...(c.ui?.title === old.name ? { title: next.name } : {}),
        ...(c.ui?.suggestions === old.suggestions
          ? { suggestions: next.suggestions }
          : {}),
      },
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [l]);

  // ui.* visibility flags the user can toggle from the playground form.
  // Default every chip to visible so out-of-the-box behaviour matches the
  // previous always-render header. Setting any of these to false hides the
  // corresponding control cluster; the brand mark, new-chat button, theme
  // toggle, and overflow menu stay always-on.
  const showModelSelector = ui.showModelSelector ?? true;
  const showDocumentPicker = ui.showDocumentPicker ?? true;
  const showToolCalls = ui.showToolCalls ?? true;
  const enableConversationHistory = ui.enableConversationHistory ?? true;

  const applyAgent = (agent: Agent) => {
    chat.updateConfig({
      systemPrompt: agent.systemPrompt,
      personality: {
        ...cfg.personality,
        name: agent.name,
        tone: agent.tone,
        avatar: agent.icon,
        ...(agent.locale ? { locale: agent.locale } : {}),
      },
      ui: {
        ...ui,
        title: agent.name,
        ...(agent.suggestions && agent.suggestions.length > 0
          ? { suggestions: agent.suggestions }
          : {}),
      },
    });
    setActiveAgentId(agent.id);
    setActiveAgent(agent.id);
    setAgentsOpen(false);
  };

  const openManager = (create: boolean) => {
    setManagerCreate(create);
    setManagerLoaded(true);
    setManagerOpen(true);
    setAgentsOpen(false);
  };

  const toggleDoc = (doc: PromptDocument) => {
    const current: PromptDocument[] = cfg.documents ?? [];
    const next = current.find((d: PromptDocument) => d.id === doc.id)
      ? current.filter((d: PromptDocument) => d.id !== doc.id)
      : [...current, doc];
    chat.updateConfig({ documents: next });
  };

  const builtInDocs: PromptDocument[] = [
    {
      id: "built-in:web",
      name: l.docWebName,
      description: l.docWebDescription,
      alwaysOn: false,
      body: "When unsure, prefer citing authoritative web sources and link to them. Distinguish between primary sources and aggregators.",
    },
    {
      id: "built-in:code",
      name: l.docCodeName,
      description: l.docCodeDescription,
      alwaysOn: false,
      body: "When reviewing code, point out: 1) correctness bugs, 2) security implications, 3) performance, 4) readability, 5) test coverage. Suggest minimal patches.",
    },
    {
      id: "built-in:sql",
      name: l.docSqlName,
      description: l.docSqlDescription,
      alwaysOn: false,
      body: "Never write destructive SQL without a WHERE clause. Prefer parameterized queries. Always state the table schema when joining.",
    },
  ];

  const docCount = cfg.documents?.length ?? 0;

  return (
    <header
      className={cn(
        "relative z-20 flex items-center justify-between gap-2 border-b border-border/60 bg-background/70 px-3 py-2.5 backdrop-blur-xl supports-[backdrop-filter]:bg-background/55 sm:px-4",
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        <span className="relative grid size-9 shrink-0 place-items-center rounded-xl grad-primary text-primary-foreground shadow-sm glow-primary">
          {activeAgent?.icon ? (
            <span className="text-lg leading-none">{activeAgent.icon}</span>
          ) : (
            <Sparkles className="size-[18px]" />
          )}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold tracking-tight">
            {ui.title ?? l.defaultTitle}
          </p>
          <p className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
            <span className="inline-block size-1.5 shrink-0 rounded-full bg-[var(--chat-success)]" />
            <span className="truncate">
              {ui.subtitle ?? (cfg.model.label || cfg.model.id || l.ready)}
            </span>
          </p>
        </div>
      </div>

      <div className="flex items-center gap-0.5">
        {/* Agents menu */}
        {showModelSelector && (
          <DropdownMenu open={agentsOpen} onOpenChange={setAgentsOpen}>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="sm"
                  className="hidden h-8 max-w-[180px] gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted-foreground hover:text-foreground sm:inline-flex"
                />
              }
            >
              <span className="text-sm leading-none">
                {activeAgent?.icon ?? "✨"}
              </span>
              <span className="truncate">
                {activeAgent?.name ?? cfg.personality?.name ?? l.agent}
              </span>
              <ChevronDown className="size-3 shrink-0 opacity-50" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              <DropdownMenuGroup>
                <DropdownMenuLabel>{l.agents}</DropdownMenuLabel>
                <div className="max-h-64 overflow-y-auto">
                  {agents.map((a) => (
                    <DropdownMenuItem
                      key={a.id}
                      onClick={() => applyAgent(a)}
                      className="gap-2"
                    >
                      <span className="text-base leading-none">
                        {a.icon ?? "🤖"}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{a.name}</span>
                      {a.id === activeAgent?.id && (
                        <Check className="size-3.5 shrink-0 text-primary" />
                      )}
                    </DropdownMenuItem>
                  ))}
                </div>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => openManager(true)}>
                <Plus className="size-3.5" />
                {l.newAgent}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => openManager(false)}>
                <Settings2 className="size-3.5" />
                {l.manageAgents}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {/* Documents menu */}
        {showDocumentPicker && (
          <DropdownMenu open={docsOpen} onOpenChange={setDocsOpen}>
            <Tooltip>
              <TooltipTrigger
                render={
                  <DropdownMenuTrigger
                    render={
                      <Button
                        aria-description={l.docsTooltip}
                        variant="ghost"
                        size="sm"
                        className="h-8 gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted-foreground hover:text-foreground"
                      />
                    }
                  />
                }
              >
                <FileText className="size-3.5" />
                <span className="max-sm:sr-only">{l.docs}</span>
                {docCount > 0 && (
                  <Badge
                    variant="secondary"
                    className="ml-0.5 h-4 min-w-4 justify-center rounded-full px-1 text-[9px] tabular-nums"
                  >
                    {docCount}
                  </Badge>
                )}
              </TooltipTrigger>
              <TooltipContent>
                {l.docsTooltip}
              </TooltipContent>
            </Tooltip>
            <DropdownMenuContent align="end" className="w-72">
              <DropdownMenuGroup>
                <DropdownMenuLabel>{l.contextDocuments}</DropdownMenuLabel>
                {builtInDocs.map((d) => {
                  const active = (cfg.documents ?? []).some(
                    (x: PromptDocument) => x.id === d.id,
                  );
                  return (
                    <DropdownMenuItem
                      key={d.id}
                      onClick={() => toggleDoc(d)}
                      className="items-start gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="flex items-center gap-2 truncate">
                          {d.name}
                          {active && (
                            <Badge
                              variant="secondary"
                              className="ml-auto text-[9px]"
                            >
                              {l.docOn}
                            </Badge>
                          )}
                        </span>
                        {d.description && (
                          <p className="mt-0.5 truncate text-xs text-muted-foreground">
                            {d.description}
                          </p>
                        )}
                      </div>
                    </DropdownMenuItem>
                  );
                })}
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <p className="px-2 py-1.5 text-xs text-muted-foreground">
                {l.docsHint}
              </p>
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        <span className="mx-1 hidden h-5 w-px bg-border/70 sm:block" />

        {/* New chat — direct action */}
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                className="rounded-lg text-muted-foreground hover:text-foreground"
                aria-label={l.newChat}
                onClick={() => chat.newConversation()}
              />
            }
          >
            <MessageSquarePlus className="size-4" />
          </TooltipTrigger>
          <TooltipContent>{l.newChat}</TooltipContent>
        </Tooltip>

        {/* Conversation history */}
        {enableConversationHistory && (
          <DropdownMenu>
            <Tooltip>
              <TooltipTrigger
                render={
                  <DropdownMenuTrigger
                    render={
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        className="rounded-lg text-muted-foreground hover:text-foreground"
                        aria-label={l.conversationHistory}
                      />
                    }
                  />
                }
              >
                <History className="size-4" />
              </TooltipTrigger>
              <TooltipContent>{l.history}</TooltipContent>
            </Tooltip>
            <DropdownMenuContent align="end" className="w-72">
              <DropdownMenuGroup>
                <DropdownMenuLabel>{l.conversationHistory}</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <ConversationList />
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {(ui.showThemeToggle ?? (ui.theme ?? "system") === "system") && (
          <ThemeToggle className="rounded-lg text-muted-foreground hover:text-foreground" />
        )}

        {showToolCalls && <ToolCallsBadge />}

        {/* Overflow */}
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                className="rounded-lg text-muted-foreground hover:text-foreground"
                aria-label={l.more}
              />
            }
          >
            <MoreHorizontal className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => openManager(false)}>
              <Settings2 className="size-3.5" />
              {l.manageAgents}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => chat.clear()}
              className="text-destructive focus:text-destructive"
            >
              <Trash2 className="size-3.5" />
              {l.clearConversation}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {managerLoaded && (
        <Suspense fallback={null}>
          <AgentManager
            open={managerOpen}
            onOpenChange={setManagerOpen}
            activeAgentId={activeAgent?.id ?? null}
            onApply={applyAgent}
            startInCreate={managerCreate}
          />
        </Suspense>
      )}
    </header>
  );
}

/** Mounted only while the menu is open: it reads every stored conversation. */
function ConversationList() {
  const chat = useChat();
  const l = useLabels();
  const conversations = chat.listConversationsMeta();
  return conversations.length === 0 ? (
      <p className="px-2 py-6 text-center text-xs text-muted-foreground">
        {l.noConversations}
        <br />
        {l.noConversationsHint}
      </p>
    ) : (
      <div className="max-h-72 overflow-y-auto">
        {conversations.map((c) => {
          const active = c.id === chat.conversationId;
          return (
            <div
              key={c.id}
              className={cn(
                "group/conv flex items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors",
                active ? "bg-accent" : "hover:bg-accent/60",
              )}
            >
              <Button
                type="button"
                variant="ghost"
                onClick={() => chat.setConversationId(c.id)}
                className="h-auto min-w-0 flex-1 justify-start gap-2 p-0 text-left font-normal hover:bg-transparent"
              >
                {active ? (
                  <Check className="size-3.5 shrink-0 text-primary" />
                ) : (
                  <span className="size-3.5 shrink-0" />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">
                    {c.title || l.newChat}
                  </span>
                  <span className="block truncate text-[11px] text-muted-foreground">
                    {l.messageCount(c.messageCount)}
                    {c.updatedAt
                      ? ` · ${relativeTime(c.updatedAt, chat.config.ui?.locale)}`
                      : ""}
                  </span>
                </span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={l.deleteConversation}
                onClick={(e) => {
                  e.stopPropagation();
                  chat.deleteConversation(c.id);
                }}
                className="size-7 shrink-0 text-muted-foreground [@media(hover:hover)]:opacity-0 transition-opacity focus-visible:opacity-100 hover:bg-foreground/10 hover:text-destructive group-hover/conv:opacity-100"
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          );
        })}
      </div>
    );
}

/** Hidden at zero, so the header stays quiet for chats that do not use tools. */
function ToolCallsBadge() {
  const count = useChat().getActiveToolCallCount();
  const l = useLabels();
  if (count === 0) return null;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <div
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-border/60 bg-card/60 px-2 text-xs font-medium text-muted-foreground"
            aria-label={l.toolCallsInProgress(count)}
          />
        }
      >
        <Wrench className="size-3.5 animate-pulse" />
        <span className="font-mono">{count}</span>
      </TooltipTrigger>
      <TooltipContent>
        {l.toolCallsInProgress(count)}
      </TooltipContent>
    </Tooltip>
  );
}

function relativeTime(ts: number, locale?: string): string {
  try {
    // The words must match the labels, which are English unless a locale is set.
    const rtf = new Intl.RelativeTimeFormat(locale ?? "en", {
      numeric: "auto",
      style: "narrow",
    });
    const min = Math.round((Date.now() - ts) / 60000);
    if (min < 1) return rtf.format(0, "second");
    if (min < 60) return rtf.format(-min, "minute");
    const hr = Math.round(min / 60);
    if (hr < 24) return rtf.format(-hr, "hour");
    const day = Math.round(hr / 24);
    if (day < 7) return rtf.format(-day, "day");
    return new Date(ts).toLocaleDateString(locale, {
      month: "short",
      day: "numeric",
    });
  } catch {
    return "";
  }
}
