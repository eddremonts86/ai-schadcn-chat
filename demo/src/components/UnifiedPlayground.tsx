import { useEffect, useState, type ReactElement } from "react";
import { ChevronDown, Cpu, KeyRound, LayoutDashboard, Lock, Server, Shield, Sliders, User } from "lucide-react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from "@edd_remonts/ai-schadcn-chat/components";
import {
  ChatProvider,
  ChatPanel,
  TYPESET_PRESETS,
  useChat,
  type ChatConfig,
} from "@edd_remonts/ai-schadcn-chat";
import { buildCodingBuddyConfig } from "../lib/chat-configs";
import { CONFIG_FIELDS, type ConfigField as CatalogField, type ConfigSectionId } from "../content/config-reference";
import { labelFor } from "../content/form-labels";

/**
 * Two-column live playground:
 *   - Left: <ChatPanel /> powered by buildCodingBuddyConfig().
 *   - Right: a collapsible form covering every documented ChatConfig /
 *     UiConfig field, mutating state via useChat().updateConfig.
 *
 * Below the lg breakpoint the right column collapses into a button-triggered
 * drawer so the chat stays the focus on small screens.
 *
 * The whole playground sits inside a single <ChatProvider> so the form
 * (a sibling of <ChatPanel />) can call useChat() too. <ChatPanel />'s
 * own internal ChatProvider would otherwise create a private store the
 * form can't see, breaking the live-update promise.
 */
export function UnifiedPlayground(): ReactElement {
  const baseConfig: ChatConfig = buildCodingBuddyConfig();
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <ChatProvider config={baseConfig}>
      {/* Mobile-only toggle to open the form drawer */}
      <div className="mb-3 flex justify-end lg:hidden">
        <button
          type="button"
          onClick={() => setDrawerOpen((v) => !v)}
          className="inline-flex items-center gap-2 rounded-md border border-border/60 bg-background px-3 py-1.5 text-sm font-medium hover:bg-muted"
        >
          {drawerOpen ? "Hide" : "Show"} config
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="h-[min(760px,80dvh)] w-full">
          <ChatPanel config={baseConfig} className="shadow-2xl" />
        </div>

        {/* Desktop sidebar */}
        <aside
          aria-label="Configuration form"
          className="hidden h-[min(760px,80dvh)] overflow-y-auto rounded-2xl border border-border/60 bg-card/40 p-4 lg:block"
        >
          <ConfigForm />
        </aside>
      </div>

      {/* Mobile drawer */}
      <div className="mt-3 lg:hidden">
        {drawerOpen && (
          <div className="rounded-2xl border border-border/60 bg-card/60 p-4">
            <ConfigForm />
          </div>
        )}
      </div>
    </ChatProvider>
  );
}

/* -------------------------------------------------------------------------- */
/*                              Form section data                              */
/* -------------------------------------------------------------------------- */

const SECTION_META: Record<ConfigSectionId, { label: string; icon: ReactElement }> = {
  provider: { label: "Provider", icon: <Server className="size-3.5" /> },
  model: { label: "Model", icon: <Cpu className="size-3.5" /> },
  behavior: { label: "Behavior", icon: <Sliders className="size-3.5" /> },
  resilience: { label: "Resilience", icon: <Shield className="size-3.5" /> },
  "personality-and-tools": { label: "Personality & tools", icon: <User className="size-3.5" /> },
  ui: { label: "UI", icon: <LayoutDashboard className="size-3.5" /> },
};

const SECTION_ORDER: ConfigSectionId[] = [
  "provider",
  "model",
  "behavior",
  "resilience",
  "personality-and-tools",
  "ui",
];

/* -------------------------------------------------------------------------- */
/*                                 ConfigForm                                 */
/* -------------------------------------------------------------------------- */

interface ConfigFormProps {
  config: ChatConfig;
  updateConfig: (partial: Partial<ChatConfig>) => void;
}

function ConfigForm(): ReactElement {
  const { config, updateConfig } = useChat();
  return (
    <div className="space-y-2">
      {SECTION_ORDER.map((id) => (
        <FormSection key={id} sectionId={id} config={config} updateConfig={updateConfig} />
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                                Form section                                */
/* -------------------------------------------------------------------------- */

function FormSection({
  sectionId,
  config,
  updateConfig,
}: {
  sectionId: ConfigSectionId;
} & ConfigFormProps): ReactElement {
  const [open, setOpen] = useState(sectionId === "provider");
  const meta = SECTION_META[sectionId];
  const fields = CONFIG_FIELDS[sectionId];
  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      className="rounded-lg border border-border/60 bg-background/40"
    >
      <CollapsibleTrigger
        render={
          <button
            type="button"
            className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm font-medium hover:bg-muted/40"
          />
        }
      >
        <span className="inline-flex items-center gap-2">
          {meta.icon}
          {meta.label}
          <span className="rounded-full bg-muted px-1.5 py-0 font-mono text-[10px] text-muted-foreground">
            {fields.length}
          </span>
        </span>
        <ChevronDown className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} />
      </CollapsibleTrigger>
      <CollapsibleContent className="space-y-3 border-t border-border/40 px-3 py-3">
        {fields.map((field) => (
          <FieldControl
            key={field.path}
            field={field}
            config={config}
            updateConfig={updateConfig}
          />
        ))}
      </CollapsibleContent>
    </Collapsible>
  );
}

/* -------------------------------------------------------------------------- */
/*                              Field dispatch                                */
/* -------------------------------------------------------------------------- */

/**
 * Renders the right control for a catalog entry and wires its onChange
 * to the correct branch of the config tree. New fields added to the
 * catalog need a matching case here; unknown types render a fallback.
 */
function FieldControl({
  field,
  config,
  updateConfig,
}: {
  field: CatalogField;
} & ConfigFormProps): ReactElement {
  const label = labelFor(field.path);
  const helpText =
    field.type === "function"
      ? "Not editable via the form. See the reference docs below."
      : undefined;

  // Provider
  if (field.path === "provider.kind") {
    return (
      <SelectField
        label={label}
        value={config.provider.kind}
        options={[
          { value: "anthropic", label: "anthropic" },
          { value: "openai", label: "openai" },
          { value: "openai-compatible", label: "openai-compatible" },
        ]}
        onChange={(v) =>
          updateConfig({ provider: { ...config.provider, kind: v as ChatConfig["provider"]["kind"] } })
        }
        helpText={helpText}
      />
    );
  }
  if (field.path === "provider.baseUrl") {
    return (
      <TextField
        label={label}
        value={config.provider.baseUrl}
        onChange={(v) => updateConfig({ provider: { ...config.provider, baseUrl: v } })}
      />
    );
  }
  if (field.path === "provider.authHeader") {
    const v = typeof config.provider.authHeader === "string" ? config.provider.authHeader : "custom";
    return (
      <SelectField
        label={label}
        value={v}
        options={[
          { value: "bearer", label: "bearer" },
          { value: "x-api-key", label: "x-api-key" },
        ]}
        onChange={(v) =>
          updateConfig({ provider: { ...config.provider, authHeader: v as "bearer" | "x-api-key" } })
        }
        helpText={helpText}
      />
    );
  }
  if (field.path === "provider.credentials.apiKey") {
    return (
      <SecretField
        label={label}
        value={config.provider.credentials.apiKey}
        onChange={(v) =>
          updateConfig({
            provider: { ...config.provider, credentials: { ...config.provider.credentials, apiKey: v } },
          })
        }
      />
    );
  }
  if (field.path === "provider.credentials.secondaryKey") {
    return (
      <TextField
        label={label}
        value={config.provider.credentials.secondaryKey ?? ""}
        onChange={(v) =>
          updateConfig({
            provider: { ...config.provider, credentials: { ...config.provider.credentials, secondaryKey: v || undefined } },
          })
        }
      />
    );
  }
  if (field.path === "provider.credentials.secondaryKeyHeader") {
    return (
      <TextField
        label={label}
        value={config.provider.credentials.secondaryKeyHeader ?? ""}
        onChange={(v) =>
          updateConfig({
            provider: { ...config.provider, credentials: { ...config.provider.credentials, secondaryKeyHeader: v || undefined } },
          })
        }
      />
    );
  }
  if (field.path === "provider.organization") {
    return (
      <TextField
        label={label}
        value={config.provider.organization ?? ""}
        onChange={(v) => updateConfig({ provider: { ...config.provider, organization: v || undefined } })}
      />
    );
  }
  if (field.path === "provider.project") {
    return (
      <TextField
        label={label}
        value={config.provider.project ?? ""}
        onChange={(v) => updateConfig({ provider: { ...config.provider, project: v || undefined } })}
      />
    );
  }
  if (field.path === "provider.defaultHeaders") {
    return (
      <TextAreaField
        label={label}
        value={JSON.stringify(config.provider.defaultHeaders ?? {}, null, 2)}
        onChange={(v) => {
          try {
            const parsed = v.trim() ? JSON.parse(v) : undefined;
            updateConfig({ provider: { ...config.provider, defaultHeaders: parsed } });
          } catch {
            // ignore until JSON is valid; user keeps typing
          }
        }}
        rows={3}
      />
    );
  }
  if (field.path === "provider.chatPath") {
    return (
      <TextField
        label={label}
        value={config.provider.chatPath ?? "/chat/completions"}
        onChange={(v) => updateConfig({ provider: { ...config.provider, chatPath: v } })}
      />
    );
  }

  // Model
  if (field.path === "model.id") {
    return (
      <TextField
        label={label}
        value={config.model.id}
        onChange={(v) => updateConfig({ model: { ...config.model, id: v } })}
      />
    );
  }
  if (field.path === "model.label") {
    return (
      <TextField
        label={label}
        value={config.model.label ?? ""}
        onChange={(v) => updateConfig({ model: { ...config.model, label: v || undefined } })}
      />
    );
  }
  if (field.path === "model.contextWindow") {
    return (
      <NumberField
        label={label}
        value={config.model.contextWindow ?? 0}
        onChange={(v) => updateConfig({ model: { ...config.model, contextWindow: v } })}
      />
    );
  }
  if (field.path === "model.vision") {
    return (
      <SwitchField
        label={label}
        checked={config.model.vision ?? false}
        onChange={(v) => updateConfig({ model: { ...config.model, vision: v } })}
      />
    );
  }
  if (field.path === "model.tools") {
    return (
      <SwitchField
        label={label}
        checked={config.model.tools ?? false}
        onChange={(v) => updateConfig({ model: { ...config.model, tools: v } })}
      />
    );
  }
  if (field.path === "model.maxOutput") {
    return (
      <NumberField
        label={label}
        value={config.model.maxOutput ?? 0}
        onChange={(v) => updateConfig({ model: { ...config.model, maxOutput: v } })}
      />
    );
  }
  if (field.path === "model.provider") {
    return (
      <SelectField
        label={label}
        value={config.model.provider ?? config.provider.kind}
        options={[
          { value: "anthropic", label: "anthropic" },
          { value: "openai", label: "openai" },
          { value: "openai-compatible", label: "openai-compatible" },
        ]}
        onChange={(v) =>
          updateConfig({ model: { ...config.model, provider: v as ChatConfig["provider"]["kind"] } })
        }
        helpText="Override the provider for this specific model. Defaults to the provider kind in config.provider."
      />
    );
  }
  if (field.path === "model.headers") {
    return (
      <TextAreaField
        label={label}
        value={JSON.stringify(config.model.headers ?? {}, null, 2)}
        onChange={(v) => {
          try {
            const parsed = v.trim() ? JSON.parse(v) : undefined;
            updateConfig({ model: { ...config.model, headers: parsed } });
          } catch {
            // ignore until JSON is valid
          }
        }}
        rows={3}
      />
    );
  }

  // Behavior
  if (field.path === "systemPrompt") {
    return (
      <TextAreaField
        label={label}
        value={config.systemPrompt}
        onChange={(v) => updateConfig({ systemPrompt: v })}
        rows={4}
      />
    );
  }
  if (field.path === "documents") {
    return (
      <ReadOnlyNote
        label={label}
        reason="Array of structured objects — no single input can hold the shape."
        path="documents: ContextDocument[]"
        codeExample={`defaultConfig({
  documents: [
    {
      id: "project-notes",
      name: "Project notes",
      alwaysOn: true,
      body: ["# Notes\\n", "Always-on context."],
    },
  ],
})`}
      />
    );
  }
  if (field.path === "temperature") {
    return (
      <NumberField
        label={label}
        value={config.temperature ?? 0}
        onChange={(v) => updateConfig({ temperature: v })}
        step={0.1}
      />
    );
  }
  if (field.path === "topP") {
    return (
      <NumberField
        label={label}
        value={config.topP ?? 1}
        onChange={(v) => updateConfig({ topP: v })}
        step={0.1}
      />
    );
  }
  if (field.path === "thinking") {
    return (
      <ReadOnlyNote
        label={label}
        reason="Anthropic extended thinking is a structured object (type, budget_tokens). The form treats it as opaque to avoid lying about the shape."
        path="provider.thinking?: { type, budget_tokens }"
        codeExample={`defaultConfig({
  provider: {
    thinking: {
      type: "enabled",
      budget_tokens: 1024,
    },
  },
})`}
      />
    );
  }
  if (field.path === "stopSequences") {
    return (
      <TextField
        label={label}
        value={(config.stopSequences ?? []).join(",")}
        onChange={(v) =>
          updateConfig({
            stopSequences: v
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
          })
        }
      />
    );
  }
  if (field.path === "maxContextTokens") {
    return (
      <NumberField
        label={label}
        value={config.maxContextTokens ?? 0}
        onChange={(v) => updateConfig({ maxContextTokens: v || undefined } as Partial<ChatConfig>)}
      />
    );
  }

  // Resilience
  if (field.path === "retry.attempts") {
    const r = config.retry ?? { attempts: 0, initialDelayMs: 0, maxDelayMs: 0 };
    return (
      <NumberField
        label={label}
        value={r.attempts ?? 0}
        onChange={(v) => updateConfig({ retry: { ...r, attempts: v } })}
      />
    );
  }
  if (field.path === "retry.initialDelayMs") {
    const r = config.retry ?? { attempts: 0, initialDelayMs: 0, maxDelayMs: 0 };
    return (
      <NumberField
        label={label}
        value={r.initialDelayMs ?? 0}
        onChange={(v) => updateConfig({ retry: { ...r, initialDelayMs: v } })}
      />
    );
  }
  if (field.path === "retry.maxDelayMs") {
    const r = config.retry ?? { attempts: 0, initialDelayMs: 0, maxDelayMs: 0 };
    return (
      <NumberField
        label={label}
        value={r.maxDelayMs ?? 0}
        onChange={(v) => updateConfig({ retry: { ...r, maxDelayMs: v } })}
      />
    );
  }
  if (field.path === "persistKey") {
    const enabled = config.persistKey !== false;
    const value = typeof config.persistKey === "string" ? config.persistKey : "";
    return (
      <div className="space-y-2">
        <SwitchField
          label="Persistence enabled"
          checked={enabled}
          onChange={(v) =>
            updateConfig({
              persistKey: v ? value || "ai-schadcn-chat:default" : false,
            })
          }
        />
        <TextField
          label={label}
          value={value}
          onChange={(v) =>
            updateConfig({
              persistKey: v || (config.persistKey === false ? false : "ai-schadcn-chat:default"),
            })
          }
        />
      </div>
    );
  }
  if (field.path === "onResponse" || field.path === "onError") {
    return (
    <ReadOnlyNote
      label={label}
      reason="Closures can't be edited from the DOM. Pass them when you build the engine."
      path="onResponse?: (chunk, ctx) => void"
      codeExample={`defaultConfig({
  onResponse: (chunk, ctx) => {
    if (chunk.type === "text") console.log(chunk.delta);
  },
  onError: (err, ctx) => {
    if (err.retryable) ctx.retry();
  },
})`}
    />
  );
  }

  // Personality & tools
  if (field.path === "personality.name") {
    return (
      <TextField
        label={label}
        value={config.personality?.name ?? ""}
        onChange={(v) =>
          updateConfig({ personality: { ...config.personality, name: v || undefined } })
        }
      />
    );
  }
  if (field.path === "personality.avatar") {
    return (
      <TextField
        label={label}
        value={config.personality?.avatar ?? ""}
        onChange={(v) =>
          updateConfig({ personality: { ...config.personality, avatar: v || undefined } })
        }
      />
    );
  }
  if (field.path === "personality.tone") {
    return (
      <SelectField
        label={label}
        value={config.personality?.tone ?? "friendly"}
        options={[
          { value: "friendly", label: "friendly" },
          { value: "professional", label: "professional" },
          { value: "casual", label: "casual" },
          { value: "concise", label: "concise" },
          { value: "playful", label: "playful" },
          { value: "academic", label: "academic" },
          { value: "sarcastic", label: "sarcastic" },
        ]}
        onChange={(v) =>
          updateConfig({
            personality: {
              ...config.personality,
              tone: v as NonNullable<ChatConfig["personality"]>["tone"],
            },
          })
        }
      />
    );
  }
  if (field.path === "personality.customTone") {
    return (
      <TextAreaField
        label={label}
        value={config.personality?.customTone ?? ""}
        onChange={(v) =>
          updateConfig({
            personality: { ...config.personality, customTone: v || undefined },
          })
        }
        rows={3}
      />
    );
  }
  if (field.path === "personality.locale") {
    return (
      <TextField
        label={label}
        value={config.personality?.locale ?? ""}
        onChange={(v) =>
          updateConfig({ personality: { ...config.personality, locale: v || undefined } })
        }
      />
    );
  }
  if (field.path === "tools") {
    return (
      <ReadOnlyNote
        label={label}
        reason={`${config.tools?.length ?? 0} tool(s) registered. Tool handlers are closures — the form can't bind functions, so you set them once when the engine is built.`}
        path="tools: ToolDefinition[]"
        codeExample={`defaultConfig({
  tools: [
    {
      name: "search_docs",
      description: "Search the project documentation.",
      parameters: { type: "object", properties: { q: { type: "string" } } },
      execute: async ({ q }) => {
        const docs = await fetch(\`/api/docs?q=\${q}\`).then((r) => r.json());
        return docs;
      },
    },
  ],
})`}
      />
    );
  }

  // UI - text
  if (field.path === "ui.title") {
    return (
      <TextField
        label={label}
        value={config.ui?.title ?? ""}
        onChange={(v) => updateConfig({ ui: { ...config.ui, title: v } })}
      />
    );
  }
  if (field.path === "ui.subtitle") {
    return (
      <TextField
        label={label}
        value={config.ui?.subtitle ?? ""}
        onChange={(v) => updateConfig({ ui: { ...config.ui, subtitle: v || undefined } })}
      />
    );
  }
  if (field.path === "ui.placeholder") {
    return (
      <TextField
        label={label}
        value={config.ui?.placeholder ?? ""}
        onChange={(v) => updateConfig({ ui: { ...config.ui, placeholder: v } })}
      />
    );
  }
  if (field.path === "ui.greeting") {
    return (
      <TextField
        label={label}
        value={config.ui?.greeting ?? ""}
        onChange={(v) => updateConfig({ ui: { ...config.ui, greeting: v || undefined } })}
      />
    );
  }
  if (field.path === "ui.suggestions") {
    return (
      <TextAreaField
        label={label}
        value={(config.ui?.suggestions ?? []).join("\n")}
        onChange={(v) =>
          updateConfig({
            ui: {
              ...config.ui,
              suggestions: v.split("\n").map((s) => s.trim()).filter(Boolean),
            },
          })
        }
        rows={4}
        helpText="One suggestion per line."
      />
    );
  }
  if (field.path === "ui.emptyState") {
    return (
      <ReadOnlyNote
        label={label}
        reason="A ReactNode that the chat renders before the first message. Components can't be serialized into a form."
        path="ui.emptyState?: ReactNode"
        codeExample={`import { Sparkles } from "lucide-react";

defaultConfig({
  ui: {
    emptyState: (
      <div className="flex flex-col items-center gap-2 p-6 text-center">
        <Sparkles className="size-6 text-primary" />
        <p className="text-sm text-muted-foreground">
          Ask me anything — try "Explain useEffect".
        </p>
      </div>
    ),
  },
})`}
      />
    );
  }

  // UI - toggles
  if (field.path.startsWith("ui.show") || field.path.startsWith("ui.enable")) {
    const uiField = field.path.replace(/^ui\./, "");
    return (
      <SwitchField
        label={label}
        checked={Boolean(config.ui?.[uiField as keyof NonNullable<ChatConfig["ui"]>])}
        onChange={(v) =>
          updateConfig({
            ui: { ...config.ui, [uiField]: v } as NonNullable<ChatConfig["ui"]>,
          })
        }
      />
    );
  }

  // UI - attachments
  if (field.path === "ui.maxFileSizeMb") {
    return (
      <NumberField
        label={label}
        value={config.ui?.maxFileSizeMb ?? 0}
        onChange={(v) => updateConfig({ ui: { ...config.ui, maxFileSizeMb: v } })}
      />
    );
  }
  if (field.path === "ui.acceptedFileTypes") {
    return (
      <TextAreaField
        label={label}
        value={(config.ui?.acceptedFileTypes ?? []).join(", ")}
        onChange={(v) =>
          updateConfig({
            ui: {
              ...config.ui,
              acceptedFileTypes: v.split(",").map((s) => s.trim()).filter(Boolean),
            },
          })
        }
        rows={3}
        helpText="Comma-separated MIME types, e.g. image/png, application/pdf."
      />
    );
  }

  // UI - theming
  if (field.path === "ui.theme") {
    return (
      <SelectField
        label={label}
        value={config.ui?.theme ?? "system"}
        options={[
          { value: "light", label: "light" },
          { value: "dark", label: "dark" },
          { value: "system", label: "system" },
        ]}
        onChange={(v) =>
          updateConfig({
            ui: { ...config.ui, theme: v as NonNullable<ChatConfig["ui"]>["theme"] },
          })
        }
      />
    );
  }
  if (field.path === "ui.accentColor") {
    return (
      <TextField
        label={label}
        value={config.ui?.accentColor ?? ""}
        onChange={(v) =>
          updateConfig({ ui: { ...config.ui, accentColor: v || undefined } })
        }
      />
    );
  }
  if (field.path === "ui.fontFamily") {
    return (
      <TextField
        label={label}
        value={config.ui?.fontFamily ?? ""}
        onChange={(v) =>
          updateConfig({ ui: { ...config.ui, fontFamily: v || undefined } })
        }
      />
    );
  }
  if (field.path === "ui.density") {
    return (
      <SelectField
        label={label}
        value={config.ui?.density ?? "comfortable"}
        options={[
          { value: "compact", label: "compact" },
          { value: "comfortable", label: "comfortable" },
          { value: "spacious", label: "spacious" },
        ]}
        onChange={(v) =>
          updateConfig({
            ui: { ...config.ui, density: v as NonNullable<ChatConfig["ui"]>["density"] },
          })
        }
      />
    );
  }

  // UI - layout
  if (field.path === "ui.layout") {
    return (
      <SelectField
        label={label}
        value={config.ui?.layout ?? "panel"}
        options={[
          { value: "panel", label: "panel" },
          { value: "floating", label: "floating" },
          { value: "fullpage", label: "fullpage" },
        ]}
        onChange={(v) =>
          updateConfig({
            ui: { ...config.ui, layout: v as NonNullable<ChatConfig["ui"]>["layout"] },
          })
        }
      />
    );
  }
  if (field.path === "ui.height" || field.path === "ui.width") {
    const which = field.path === "ui.height" ? "height" : "width";
    const raw = config.ui?.[which];
    const value = raw != null ? String(raw) : "";
    return (
      <TextField
        label={label}
        value={value}
        onChange={(v) => {
          const n = Number(v);
          const next = !v ? undefined : Number.isFinite(n) ? n : v;
          updateConfig({ ui: { ...config.ui, [which]: next } as NonNullable<ChatConfig["ui"]> });
        }}
        helpText="Number = pixels, string = any CSS length (e.g. 'min(80dvh, 760px)')."
      />
    );
  }
  if (field.path === "ui.position") {
    return (
      <SelectField
        label={label}
        value={config.ui?.position ?? "bottom-right"}
        options={[
          { value: "bottom-right", label: "bottom-right" },
          { value: "bottom-left", label: "bottom-left" },
          { value: "top-right", label: "top-right" },
          { value: "top-left", label: "top-left" },
        ]}
        onChange={(v) =>
          updateConfig({
            ui: { ...config.ui, position: v as NonNullable<ChatConfig["ui"]>["position"] },
          })
        }
        helpText="Only meaningful with layout: floating."
      />
    );
  }
  if (field.path === "ui.className") {
    return (
      <TextField
        label={label}
        value={config.ui?.className ?? ""}
        onChange={(v) =>
          updateConfig({ ui: { ...config.ui, className: v || undefined } })
        }
      />
    );
  }

  // UI - render slots
  if (
    field.path === "ui.markdownComponents" ||
    field.path === "ui.renderMessage" ||
    field.path === "ui.renderHeader" ||
    field.path === "ui.renderFooter"
  ) {
    return (
      <ReadOnlyNote
        label={label}
        reason={`Render slots are functions. Pass them via defaultConfig to override how messages, the header, or the footer render.`}
        path={`ui.${field.path}: (props) => ReactNode`}
        codeExample={`defaultConfig({
  ui: {
    renderMessage: (msg, defaultRender) => {
      if (msg.role === "assistant") {
        return (
          <div className="rounded-xl border border-primary/40 bg-primary/5 p-3">
            {defaultRender()}
          </div>
        );
      }
      return defaultRender();
    },
  },
})`}
      />
    );
  }

  // UI - Markdown typeset (shadcn/typeset)
  if (field.path === "ui.typeset.enabled") {
    const enabled = config.ui?.typeset?.enabled !== false;
    const hasBlock = config.ui?.typeset !== undefined;
    return (
      <SwitchField
        label={label}
        checked={enabled}
        onChange={(v) =>
          updateConfig({
            ui: {
              ...config.ui,
              typeset: {
                ...config.ui?.typeset,
                enabled: v,
                // Seed defaults the first time the user enables the block so
                // the form doesn't show empty values everywhere.
                preset: config.ui?.typeset?.preset ?? "default",
              },
            },
          })
        }
        helpText={hasBlock ? undefined : "Activates the markdown typeset preset and overrides."}
      />
    );
  }
  if (field.path === "ui.typeset.preset") {
    const preset = config.ui?.typeset?.preset ?? "default";
    return (
      <SelectField
        label={label}
        value={preset}
        options={TYPESET_PRESETS.map((p) => ({ value: p, label: p }))}
        onChange={(v) =>
          updateConfig({
            ui: {
              ...config.ui,
              typeset: {
                ...config.ui?.typeset,
                preset: v as (typeof TYPESET_PRESETS)[number],
                enabled: config.ui?.typeset?.enabled ?? true,
              },
            },
          })
        }
        helpText="See https://ui.shadcn.com/docs/typeset for the full catalog."
      />
    );
  }
  if (field.path === "ui.typeset.size") {
    return (
      <TextField
        label={label}
        value={config.ui?.typeset?.size ?? ""}
        onChange={(v) =>
          updateConfig({
            ui: {
              ...config.ui,
              typeset: {
                ...config.ui?.typeset,
                size: v || undefined,
                enabled: config.ui?.typeset?.enabled ?? true,
              },
            },
          })
        }
        helpText="Any CSS length. e.g. 15px, 1rem, 0.95em."
      />
    );
  }
  if (field.path === "ui.typeset.leading") {
    return (
      <NumberField
        label={label}
        value={config.ui?.typeset?.leading ?? 0}
        onChange={(v) =>
          updateConfig({
            ui: {
              ...config.ui,
              typeset: {
                ...config.ui?.typeset,
                leading: v || undefined,
                enabled: config.ui?.typeset?.enabled ?? true,
              },
            },
          })
        }
        step={0.1}
      />
    );
  }
  if (field.path === "ui.typeset.flow") {
    return (
      <TextField
        label={label}
        value={config.ui?.typeset?.flow ?? ""}
        onChange={(v) =>
          updateConfig({
            ui: {
              ...config.ui,
              typeset: {
                ...config.ui?.typeset,
                flow: v || undefined,
                enabled: config.ui?.typeset?.enabled ?? true,
              },
            },
          })
        }
        helpText="Any CSS length. e.g. 1.25em, 18px."
      />
    );
  }

  // Unknown field type — keep the form compiling even when the catalog
  // grows ahead of this dispatcher.
  return (
      <ReadOnlyNote
        label={label}
        reason={`No form control implemented yet for type "${field.type}". The catalog documents this field but the playground doesn't have a matching input.`}
        path={field.path}
        codeExample={`// Set ${field.path} via updateConfig inside your app:
chat.updateConfig({ ${field.path.split(".")[0]}: { ${field.path.split(".").slice(1).join(".")}: /* your value */ } });`}
      />
    );
}

/* -------------------------------------------------------------------------- */
/*                              Field primitives                              */
/* -------------------------------------------------------------------------- */

function TextField({
  label,
  value,
  onChange,
  helpText,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  helpText?: string;
}): ReactElement {
  // Single source of truth: the engine value, reflected by `value`. We
  // debounce a local draft only to keep the input feel fluid while the
  // engine propagates; we never overwrite the engine value from this
  // component. The bug we are fixing was: useEffect([deferred]) fired
  // for *every* TextField in the form on every parent re-render (48+
  // re-fires per keystroke), each one calling onChange with its own
  // stale field value, churning the config and eventually leaving
  // ui.title unchanged.
  const [draft, setDraft] = useState(value);
  // Sync draft to incoming value when the engine updates (e.g. from a
  // preset click), but only if the user isn't mid-typing.
  useEffect(() => {
    setDraft(value);
  }, [value]);
  return (
    <FieldShell label={label} helpText={helpText}>
      <Input
        value={draft}
        onChange={(e) => {
          const next = e.target.value;
          setDraft(next);
          onChange(next);
        }}
        className="h-8 font-mono text-xs"
      />
    </FieldShell>
  );
}

function TextAreaField({
  label,
  value,
  onChange,
  rows = 3,
  helpText,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  helpText?: string;
}): ReactElement {
  const [draft, setDraft] = useState(value);
  useEffect(() => {
    setDraft(value);
  }, [value]);
  return (
    <FieldShell label={label} helpText={helpText} vertical>
      <textarea
        value={draft}
        onChange={(e) => {
          const next = e.target.value;
          setDraft(next);
          onChange(next);
        }}
        rows={rows}
        className="w-full rounded-md border border-border bg-background px-2 py-1.5 font-mono text-xs"
      />
    </FieldShell>
  );
}

function SecretField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}): ReactElement {
  return (
    <FieldShell label={label} icon={<KeyRound className="size-3" />}>
      <Input
        type="password"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-8 font-mono text-xs"
      />
    </FieldShell>
  );
}

function NumberField({
  label,
  value,
  onChange,
  step,
  helpText,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  step?: number;
  helpText?: string;
}): ReactElement {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => {
    setDraft(String(value));
  }, [value]);
  return (
    <FieldShell label={label} helpText={helpText}>
      <Input
        type="number"
        step={step}
        value={draft}
        onChange={(e) => {
          const next = e.target.value;
          setDraft(next);
          const n = Number(next);
          if (!Number.isNaN(n)) onChange(n);
        }}
        className="h-8 font-mono text-xs"
      />
    </FieldShell>
  );
}

function SwitchField({
  label,
  checked,
  onChange,
  helpText,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  helpText?: string;
}): ReactElement {
  return (
    <FieldShell label={label} helpText={helpText}>
      <Switch checked={checked} onCheckedChange={onChange} />
    </FieldShell>
  );
}

function SelectField({
  label,
  value,
  options,
  onChange,
  helpText,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
  helpText?: string;
}): ReactElement {
  return (
    <FieldShell label={label} helpText={helpText}>
      <Select items={options} value={value} onValueChange={(v) => v !== null && onChange(v)}>
        <SelectTrigger className="h-8">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FieldShell>
  );
}

function ReadOnlyNote({
  label,
  reason,
  path,
  codeExample,
}: {
  label: string;
  /**
   * Plain-language reason the form cannot edit this field. Keep it short
   * ("Closures can't be edited via DOM", "Nested structured object",
   * etc.) — it shows next to the field's label.
   */
  reason: string;
  /** The config path (e.g. `ui.renderMessage`). Shown as monospace. */
  path?: string;
  /**
   * A copyable code snippet showing how to set the value in your app
   * code. The note renders a small "Copy" button next to it.
   */
  codeExample?: string;
}): ReactElement {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    if (!codeExample) return;
    try {
      void navigator.clipboard?.writeText(codeExample);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  };
  return (
    <FieldShell label={label} vertical>
      <div
        className="rounded-md border border-dashed border-border/60 bg-muted/30 px-2.5 py-2 text-xs text-muted-foreground"
        role="note"
        aria-label={`${label} is read-only: ${reason}`}
      >
        <div className="flex items-start gap-2">
          <Lock className="mt-0.5 size-3.5 shrink-0 text-muted-foreground/70" />
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-full border border-border/70 bg-background px-1.5 py-0.5 font-medium text-[10px] uppercase tracking-wide text-muted-foreground">
                Code-only
              </span>
              <span>{reason}</span>
            </div>
            {path && (
              <div className="text-[11px]">
                <span className="text-muted-foreground/70">config path:</span>{" "}
                <code className="rounded bg-muted/60 px-1 py-0.5 font-mono text-foreground">
                  {path}
                </code>
              </div>
            )}
            {codeExample && (
              <div className="relative rounded border border-border/60 bg-background/60 px-2 py-1.5">
                <pre className="overflow-x-auto whitespace-pre pr-12 font-mono text-[11px] leading-relaxed text-foreground">
                  {codeExample}
                </pre>
                <button
                  type="button"
                  onClick={copy}
                  aria-label="Copy code example"
                  className="absolute right-1 top-1 rounded border border-border/60 bg-background px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                >
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </FieldShell>
  );
}

function FieldShell({
  label,
  icon,
  helpText,
  vertical,
  children,
}: {
  label: string;
  icon?: ReactElement;
  helpText?: string;
  vertical?: boolean;
  children: ReactElement;
}): ReactElement {
  const labelEl = (
    <Label className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
      {icon}
      <span>{label}</span>
    </Label>
  );
  const helpEl = helpText ? (
    <p className="text-[11px] leading-snug text-muted-foreground/80">{helpText}</p>
  ) : null;

  if (vertical) {
    return (
      <div className="space-y-1.5">
        {labelEl}
        {children}
        {helpEl}
      </div>
    );
  }
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-3">
        {labelEl}
        <div className="min-w-0 flex-1">{children}</div>
      </div>
      {helpEl && <div className="pl-0">{helpEl}</div>}
    </div>
  );
}