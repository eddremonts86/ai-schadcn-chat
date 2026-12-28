/**
 * MessageInput — thin local adapter built on top of the official shadcn
 * `Attachment` component (from `base-rhea`).
 *
 * The official `shadcn-ui/ui` repo does not ship a `message-input` block
 * itself; instead, the shadcn docs (message.mdx, attachment.mdx) show
 * consumers composing `Input` + `InputGroup` + `Button` + `Attachment`.
 * This component is the same composition, themed for ai-schadcn-chat:
 *
 *   <textarea> (autosize)
 *     + paperclip trigger → file input → Attachment chips
 *     + send/stop button (calls chat.send / chat.abort)
 *
 * The component is intentionally framework-agnostic at the seams: it
 * accepts `onSend(content, attachments)` for headless use, but also reads
 * from the package's `useChat()` hook when no callback is provided so the
 * demo / one-shot wiring stays trivial.
 */
import {
  Check,
  ChevronDown,
  FileText,
  Loader2,
  Mic,
  MicOff,
  Paperclip,
  Send,
  Settings2,
  Square,
} from "lucide-react";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent as ReactDragEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { useChat } from "../../hooks/useChat.js";
import { useLabels } from "../../hooks/useLabels.js";
import { useVoiceInput } from "../../lib/voice.js";
import {
  getActiveProviderId,
  listProviders,
  profileToConfig,
  setActiveProviderId,
} from "../../lib/providers.js";
import { Button } from "../ui/button.js";
import { Input, Textarea } from "../ui/input.js";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "../ui/tooltip.js";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../ui/popover.js";
import {
  Attachment,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
} from "./Attachment.js";
import { AttachmentPreview } from "./AttachmentPreview.js";
import { filesToAttachments } from "../../lib/attachments.js";
import type {
  AttachmentMeta,
  ModelDescriptor,
  ProviderProfile,
} from "../../types/chat.js";
import { cn } from "../../lib/utils.js";

/** Loaded the first time it is opened. */
const ProviderManager = lazy(() =>
  import("./ProviderManager.js").then((m) => ({ default: m.ProviderManager })),
);

export interface MessageInputProps {
  /** Optional headless submit handler. When omitted, the input calls
   *  `useChat().send(text, attachments)`. */
  onSend?: (content: string, attachments: AttachmentMeta[]) => void | Promise<void>;
  /** Streaming state — toggles the trailing button between "send" and "stop". */
  streaming?: boolean;
  /** Disable the input entirely (e.g. while uploading). */
  disabled?: boolean;
  /** Override the trailing button render. */
  renderSendButton?: (props: {
    disabled: boolean;
    onClick: () => void;
  }) => ReactNode;
  /** Extra className on the form. */
  className?: string;
  /** Extra className on the inner content wrapper (the composer card and hint
   *  text), merged over the default `max-w-3xl` via tailwind-merge. Use this
   *  to let the composer use more horizontal space in wide layouts. */
  contentClassName?: string;
}

export function MessageInput(props: MessageInputProps) {
  const { onSend, streaming, disabled, renderSendButton, className, contentClassName } = props;

  const chat = useChat();
  const cfg = chat.config;
  const ui = cfg.ui ?? {};

  const l = useLabels();

  const [text, setText] = useState("");
  const [attachments, setAttachments] = useState<AttachmentMeta[]>([]);
  const [uploadingCount, setUploadingCount] = useState(0);
  const [fileError, setFileError] = useState<string | null>(null);
  const fileErrorTimerRef = useRef<number | null>(null);

  const flashFileError = (msg: string) => {
    setFileError(msg);
    if (fileErrorTimerRef.current !== null) {
      window.clearTimeout(fileErrorTimerRef.current);
    }
    fileErrorTimerRef.current = window.setTimeout(() => setFileError(null), 4000);
  };
  useEffect(
    () => () => {
      if (fileErrorTimerRef.current !== null) {
        window.clearTimeout(fileErrorTimerRef.current);
      }
    },
    [],
  );
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lastHeightRef = useRef(0);

  // Autosize: grow with content up to a max (then scroll), and collapse back to
  // the single-row height whenever the text is cleared (e.g. after sending).
  // Runs on every `text` change so programmatic resets are handled too. To let
  // the CSS height transition animate, we measure against `auto`, then restore
  // the previous height and force a reflow so the browser tweens prev → next
  // instead of committing the measured `auto` height as the start value.
  const MAX_TEXTAREA_HEIGHT = 200;
  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    const prev = lastHeightRef.current;
    el.style.height = "auto";
    const next = Math.min(el.scrollHeight, MAX_TEXTAREA_HEIGHT);
    if (prev && prev !== next) {
      el.style.height = `${prev}px`;
      void el.offsetHeight; // commit the base height so the transition has a start
    }
    el.style.height = `${next}px`;
    lastHeightRef.current = next;
  }, [text]);

  const isStreaming = streaming ?? chat.isStreaming;
  const canSend =
    !isStreaming &&
    !disabled &&
    (text.trim().length > 0 || attachments.length > 0);
  const enableFileUpload = ui.enableFileUpload ?? true;
  const enableVoiceInput = ui.enableVoiceInput ?? false;

  // Voice input: append interim transcripts to the textarea as the user
  // speaks. When the user clicks the Mic button a second time we stop and
  // the final transcript is committed to the text state. Errors (no mic
  // permission, browser unsupported) are surfaced through `voice.error`
  // and logged; the textarea stays usable.
  const voice = useVoiceInput({
    lang: ui.locale,
    onResult: (transcript) => {
      // Append the latest transcript to whatever the user has already
      // typed. This keeps repeated sessions additive (the user can edit
      // freely between presses) without losing what the recognizer just
      // produced.
      setText((prev) => {
        const sep = prev.length > 0 && !prev.endsWith(" ") ? " " : "";
        return prev + sep + transcript;
      });
    },
  });

  const [providerMgrOpen, setProviderMgrOpen] = useState(false);
  const [providerMgrLoaded, setProviderMgrLoaded] = useState(false);
  const [providerMgrCreate, setProviderMgrCreate] = useState(false);
  const [activeProviderId, setActiveProvider] = useState<string | null>(() =>
    getActiveProviderId(),
  );

  const applyProvider = (profile: ProviderProfile, model?: ModelDescriptor) => {
    // Don't clobber a working key with an empty one: if the profile has no key
    // but points at the same endpoint that's already configured (e.g. the key
    // came from env), reuse the live credentials.
    const current = chat.config.provider;
    const effectiveKey =
      profile.apiKey ||
      (current.baseUrl === profile.baseUrl
        ? (current.credentials?.apiKey ?? "")
        : "");
    chat.updateConfig(
      profileToConfig({ ...profile, apiKey: effectiveKey }, model),
    );
    setActiveProviderId(profile.id);
    setActiveProvider(profile.id);
  };

  const submit = async () => {
    if (!canSend) return;
    const t = text.trim();
    setText("");
    const att = attachments;
    setAttachments([]);
    if (onSend) {
      await onSend(t, att);
    } else {
      await chat.send(t, att);
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void submit();
    }
  };

  const onFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files);
      const maxMb = ui.maxFileSizeMb ?? 10;
      const acceptedTypes = ui.acceptedFileTypes ?? [];
      const oversized = list.filter((f) => f.size > maxMb * 1024 * 1024);
      const rejected = oversized.length > 0;
      const filtered = oversized.length > 0
        ? list.filter((f) => f.size <= maxMb * 1024 * 1024)
        : list;
      const filteredByType =
        acceptedTypes.length > 0
          ? filtered.filter((f) =>
              acceptedTypes.some((t) => f.type === t || f.type.startsWith(`${t}/`)),
            )
          : filtered;
      const mimeRejected = filtered.length - filteredByType.length;
      if (rejected || mimeRejected > 0) {
        const reasons: string[] = [];
        if (rejected) {
          reasons.push(l.filesTooLarge(oversized.length, maxMb));
        }
        if (mimeRejected > 0) {
          reasons.push(l.filesUnsupported(mimeRejected));
        }
        const msg = l.filesRejected(reasons);
        // eslint-disable-next-line no-console
        console.warn(`[MessageInput] ${msg}`, { maxMb, acceptedTypes });
        flashFileError(msg);
        if (filteredByType.length === 0) return;
      }
      setUploadingCount((n) => n + filteredByType.length);
      try {
        const atts = await filesToAttachments(filteredByType, cfg);
        setAttachments((prev) => [...prev, ...atts]);
      } catch (err) {
        chat.config.onError?.(
          {
            code: "bad_request",
            message:
              (err instanceof Error ? err.message : String(err)) ??
              "File upload failed",
            retryable: false,
          },
          { conversationId: chat.conversationId },
        );
      } finally {
        setUploadingCount((n) => Math.max(0, n - filteredByType.length));
      }
    },
    [
      cfg,
      chat.config,
      chat.conversationId,
      ui.maxFileSizeMb,
      ui.acceptedFileTypes,
      l,
    ],
  );

  const onFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) void onFiles(e.target.files);
    e.target.value = "";
  };

  const onDrop = (e: ReactDragEvent<HTMLFormElement>) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files) void onFiles(e.dataTransfer.files);
  };

  const onDragOver = (e: ReactDragEvent<HTMLFormElement>) => {
    if (!enableFileUpload) return;
    e.preventDefault();
    setDragOver(true);
  };

  const removeAttachment = (att: AttachmentMeta) => {
    setAttachments((prev) => prev.filter((a) => a.id !== att.id));
  };

  const openProviderMgr = (create: boolean) => {
    setProviderMgrCreate(create);
    setProviderMgrLoaded(true);
    setProviderMgrOpen(true);
  };

  return (
    <form
      ref={formRef}
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className={cn(
        "relative z-10 px-3 pb-3 pt-2 sm:px-4 sm:pb-4",
        className,
      )}
      onDragOver={onDragOver}
      onDragLeave={() => setDragOver(false)}
      onDrop={onDrop}
    >
      <div
        className={cn(
          "mx-auto w-full max-w-3xl rounded-2xl border bg-card/80 p-2 backdrop-blur-xl transition-[box-shadow,border-color] duration-200",
          "chat-composer border-border/70",
          dragOver && "border-primary/60 ring-2 ring-primary/30",
          contentClassName,
        )}
      >
        {(attachments.length > 0 || uploadingCount > 0) && (
          <div className="flex max-h-44 flex-wrap gap-2 overflow-y-auto px-1 pb-2 pt-1 scrollbar-thin">
            {attachments.map((att) => (
              <AttachmentPreview
                key={att.id}
                att={att}
                onRemove={() => removeAttachment(att)}
              />
            ))}
            {Array.from({ length: uploadingCount }).map((_, i) => (
              <Attachment key={`uploading-${i}`} size="sm" state="uploading">
                <AttachmentMedia>
                  <Loader2 className="size-4 animate-spin" />
                </AttachmentMedia>
                <AttachmentContent>
                  <AttachmentTitle>{l.uploading}</AttachmentTitle>
                  <AttachmentDescription>{l.readingFile}</AttachmentDescription>
                </AttachmentContent>
              </Attachment>
            ))}
          </div>
        )}

        <div className="flex items-end gap-1.5">
          {enableFileUpload && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                hidden
                multiple
                onChange={onFileInput}
                accept={(ui.acceptedFileTypes ?? []).join(",")}
              />
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-9 shrink-0 rounded-xl text-muted-foreground hover:text-foreground"
                      onClick={() => fileInputRef.current?.click()}
                      aria-label={l.attachFiles}
                      aria-description={l.attachFilesTooltip}
                      disabled={disabled}
                    />
                  }
                >
                  <Paperclip className="size-[18px]" />
                </TooltipTrigger>
                <TooltipContent>
                  {l.attachFilesTooltip}
                </TooltipContent>
              </Tooltip>
            </>
          )}

          {enableVoiceInput && voice.supported && (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Button
                    type="button"
                    variant={voice.listening ? "destructive" : "ghost"}
                    size="icon"
                    className={cn(
                      "size-9 shrink-0 rounded-xl text-muted-foreground hover:text-foreground",
                      voice.listening && "ring-2 ring-primary/60 animate-pulse",
                    )}
                    onClick={() => {
                      if (voice.listening) voice.stop();
                      else voice.start();
                    }}
                    aria-label={voice.listening ? l.stopDictation : l.startDictation}
                    disabled={disabled}
                  />
                }
              >
                {voice.listening ? (
                  <MicOff className="size-[18px]" />
                ) : (
                  <Mic className="size-[18px]" />
                )}
              </TooltipTrigger>
              <TooltipContent>
                {voice.listening ? l.stopDictation : l.startDictation}
              </TooltipContent>
            </Tooltip>
          )}

          <Textarea
            ref={textareaRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={ui.placeholder ?? l.placeholder}
            aria-label={ui.placeholder ?? l.placeholder}
            rows={1}
            disabled={disabled}
            className="max-h-[200px] min-h-[40px] flex-1 resize-none overflow-y-auto border-0 bg-transparent px-1 py-2 text-[0.9375rem] shadow-none scrollbar-thin transition-[height] duration-150 ease-out focus-visible:ring-0 focus-visible:ring-offset-0 motion-reduce:transition-none"
          />

          <ModelSwitcher
            currentModelId={cfg.model.id}
            activeProviderId={activeProviderId}
            onPick={applyProvider}
            onManage={() => openProviderMgr(false)}
          />

          {isStreaming ? (
            <Button
              type="button"
              variant="destructive"
              size="icon"
              className="size-9 shrink-0 rounded-xl"
              onClick={() => chat.abort()}
              aria-label={l.stopGenerating}
            >
              <Square className="size-3.5 fill-current" />
            </Button>
          ) : renderSendButton ? (
            renderSendButton({
              disabled: !canSend,
              onClick: () => void submit(),
            })
          ) : (
            <Button
              type="submit"
              size="icon"
              disabled={!canSend}
              aria-label={l.sendMessage}
              className={cn(
                "size-9 shrink-0 rounded-xl border-0 text-primary-foreground transition-all",
                canSend
                  ? "grad-primary glow-primary hover:brightness-110"
                  : "bg-muted text-muted-foreground",
              )}
            >
              <Send className="size-4" />
            </Button>
          )}
        </div>
      </div>

      <p className={cn("mx-auto mt-2 max-w-3xl px-1 text-center text-[11px] text-muted-foreground", contentClassName)}>
        {l.inputHint.split(/(\{enter\}|\{shiftEnter\})/).map((part, i) =>
          part === "{enter}" || part === "{shiftEnter}" ? (
            <kbd
              key={i}
              className="rounded border border-border/70 bg-muted/60 px-1 font-sans text-[10px]"
            >
              {part === "{enter}" ? l.enterKey : l.shiftEnterKey}
            </kbd>
          ) : (
            part
          ),
        )}
      </p>

      {fileError && (
        <p
          role="status"
          className="mx-auto mt-1 max-w-3xl px-1 text-center text-[11px] text-destructive"
        >
          {fileError}
        </p>
      )}

      {dragOver && (
        <div className="pointer-events-none absolute inset-2 flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-primary/50 bg-primary/5 text-sm font-medium text-primary backdrop-blur-sm">
          <FileText className="size-4" />
          {l.dropFiles}
        </div>
      )}

      {providerMgrLoaded && (
        <Suspense fallback={null}>
          <ProviderManager
            open={providerMgrOpen}
            onOpenChange={setProviderMgrOpen}
            activeProviderId={activeProviderId}
            onApply={(p) => applyProvider(p)}
            startInCreate={providerMgrCreate}
          />
        </Suspense>
      )}
    </form>
  );
}

function ModelSwitcher({
  currentModelId,
  activeProviderId,
  onPick,
  onManage,
}: {
  currentModelId: string;
  activeProviderId: string | null;
  onPick: (profile: ProviderProfile, model: ModelDescriptor) => void;
  onManage: () => void;
}) {
  const l = useLabels();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const providers = useMemo(() => (open ? listProviders() : []), [open]);
  // Reachability of self-hosted providers, probed live while the menu is open.
  const [localStatus, setLocalStatus] = useState<Record<string, "up" | "down">>({});

  // Providers pointing at a self-hosted server (Ollama, LM Studio, a proxy
  // path). They ship with a placeholder key so they look "configured", but
  // nothing works unless that server is actually running.
  const isLocalProvider = (p: ProviderProfile) =>
    /(localhost|127\.0\.0\.1|0\.0\.0\.0)/.test(p.baseUrl) || p.baseUrl.startsWith("/");

  // While the menu is open, ping each local server's /models endpoint so we
  // only list the ones that actually respond. Cross-origin targets use
  // no-cors (a resolved opaque response still proves the socket is live);
  // same-origin proxy paths can read the real status.
  useEffect(() => {
    if (!open) {
      setLocalStatus({});
      return;
    }
    const locals = providers.filter(isLocalProvider);
    if (locals.length === 0) return;
    let cancelled = false;
    const controllers: AbortController[] = [];
    for (const p of locals) {
      const ctrl = new AbortController();
      controllers.push(ctrl);
      const timer = setTimeout(() => ctrl.abort(), 1500);
      const url = `${p.baseUrl.replace(/\/+$/, "")}/models`;
      const probe = p.baseUrl.startsWith("/")
        ? fetch(url, { method: "GET", signal: ctrl.signal }).then((r) => {
            // A real model server needs auth (401/403) or returns JSON. A
            // static/SPA host answers this path with a 200 HTML fallback —
            // don't mistake that for a running server.
            if (r.status === 401 || r.status === 403) return true;
            return r.ok && (r.headers.get("content-type") ?? "").includes("json");
          })
        : fetch(url, { method: "GET", mode: "no-cors", signal: ctrl.signal }).then(() => true);
      probe
        .catch(() => false)
        .then((up) => {
          clearTimeout(timer);
          if (!cancelled) setLocalStatus((s) => ({ ...s, [p.id]: up ? "up" : "down" }));
        });
    }
    return () => {
      cancelled = true;
      for (const c of controllers) c.abort();
    };
  }, [open, providers]);

  const f = filter.toLowerCase();
  // Only surface providers you can actually use right now: ones with a key,
  // the key-less on-device kind, or whichever is currently active (so the
  // live selection is never hidden). Local providers must also be reachable.
  const isUsable = (p: ProviderProfile) => {
    if (p.id === activeProviderId) return true;
    if (isLocalProvider(p)) return localStatus[p.id] === "up";
    return p.kind === "chrome-builtin" || Boolean(p.apiKey);
  };
  const groups = providers
    .filter(isUsable)
    .map((p) => ({
      provider: p,
      models: p.models.filter(
        (m) =>
          !f ||
          m.id.toLowerCase().includes(f) ||
          (m.label ?? "").toLowerCase().includes(f) ||
          p.name.toLowerCase().includes(f),
      ),
    }))
    .filter((g) => g.models.length > 0);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="hidden h-9 shrink-0 gap-1 rounded-xl border border-border/60 px-2.5 text-xs font-medium text-muted-foreground hover:text-foreground sm:inline-flex"
            aria-label={l.selectModel}
          />
        }
      >
        <span className="max-w-[120px] truncate font-mono text-[11px]">
          {currentModelId || l.selectModel}
        </span>
        <ChevronDown className="size-3 opacity-60" />
      </PopoverTrigger>
      <PopoverContent align="end" aria-label={l.selectModel} className="w-80 p-0">
        <div className="border-b p-2">
          <Input
            type="text"
            placeholder={l.searchModels}
            aria-label={l.searchModels}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="h-8 text-xs"
          />
        </div>
        <div className="max-h-72 overflow-y-auto p-1">
          {groups.length === 0 ? (
            <div className="p-4 text-center text-xs text-muted-foreground">
              {l.noModels}
            </div>
          ) : (
            groups.map(({ provider, models }) => (
              <div key={provider.id} className="mb-1">
                <p className="flex items-center gap-1.5 px-2 py-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                  <span className="text-sm leading-none">{provider.icon}</span>
                  {provider.name}
                  {!provider.apiKey && provider.kind !== "chrome-builtin" && (
                    <span className="rounded bg-muted px-1 text-[8px] normal-case text-muted-foreground">
                      {l.noKey}
                    </span>
                  )}
                  {isLocalProvider(provider) &&
                    (localStatus[provider.id] === "up" ? (
                      <span
                        title={l.localServerTooltip}
                        className="rounded bg-muted px-1 text-[8px] normal-case text-[color:var(--chat-success)]"
                      >
                        {l.localServer}
                      </span>
                    ) : (
                      <span
                        title={l.offlineServerTooltip}
                        className="rounded bg-muted px-1 text-[8px] normal-case text-[color:var(--chat-warning)]"
                      >
                        {l.offlineServer}
                      </span>
                    ))}
                </p>
                {models.map((m) => {
                  const active =
                    m.id === currentModelId && provider.id === activeProviderId;
                  return (
                    <Button
                      key={`${provider.id}:${m.id}`}
                      type="button"
                      variant="ghost"
                      onClick={() => {
                        onPick(provider, m);
                        setOpen(false);
                      }}
                      className={cn(
                        "h-auto w-full justify-between gap-2 rounded-sm px-2 py-1.5 text-left text-xs font-normal",
                        active && "bg-accent/50",
                      )}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">
                          {m.label ?? m.id}
                        </span>
                        <span className="block truncate font-mono text-[10px] text-muted-foreground">
                          {m.id}
                        </span>
                      </span>
                      {active && <Check className="size-3.5 shrink-0 text-primary" />}
                    </Button>
                  );
                })}
              </div>
            ))
          )}
        </div>
        <div className="border-t p-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setOpen(false);
              onManage();
            }}
            className="h-8 w-full justify-start gap-2 rounded-sm px-2 text-xs font-normal text-muted-foreground hover:text-foreground"
          >
            <Settings2 className="size-3.5" />
            {l.manageProviders}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}