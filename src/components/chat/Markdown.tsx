/**
 * Markdown — renders assistant/tool message content as rich GitHub-flavored
 * Markdown with syntax-highlighted code blocks (copy + language label),
 * tables, links, and lists.
 *
 * TanStack Markdown parses the text and our extensions add what replies need on
 * top. HTML is text unless an extension recognises the tag, so nothing the
 * model writes reaches the page as HTML. The renderer is memoized, and parsing
 * is deferred so a very long reply does not block typing or scrolling while it
 * streams.
 *
 * Styling: when `typeset` is set, the container gets `typeset` + the chosen
 * preset class + CSS variables for any rhythm overrides. When omitted or
 * `enabled === false`, we fall back to `ai-prose` so existing consumers see
 * no change. Either way, the per-element classes in `components` below still
 * apply — Tailwind utilities win specificity over typeset's `:where()` rules.
 */
import { Check, Copy } from "lucide-react";
import { memo, useDeferredValue, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { autolinksExtension } from "@tanstack/markdown/extensions/autolinks";
import { streamingMarkdownExtension } from "@tanstack/markdown/extensions/streaming";
import { Markdown as TanStackMarkdown } from "@tanstack/markdown/react";
import { Button } from "../ui/button.js";
import { useLabels } from "../../hooks/useLabels.js";
import { highlight } from "../../lib/highlight.js";
import {
  bareLinks,
  characterReferences,
  htmlDetails,
  htmlTags,
  markHardBreaks,
  remoteImagesAsLinks,
} from "../../lib/markdown-extensions.js";
import { cn } from "../../lib/utils.js";
import type { MarkdownComponents, TypesetConfig } from "../../types/chat.js";

const EXTENSIONS = [
  htmlDetails,
  htmlTags,
  characterReferences,
  autolinksExtension(),
  bareLinks,
  streamingMarkdownExtension(),
];
const EXTENSIONS_WITHOUT_REMOTE_IMAGES = [...EXTENSIONS, remoteImagesAsLinks];

/** After the parser has checked the address: `?a=1&amp;b=2` is a common way to write it. */
const decodeAmpersands = (_url: string, _kind: string, checked: string) =>
  checked.replaceAll("&amp;", "&");

/** What TanStack Markdown calls a block that names no language. */
const NO_LANGUAGE = "plaintext";

function CopyButton({ getText }: { getText: () => string }) {
  const l = useLabels();
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant="ghost"
      aria-label={l.copyCode}
      onClick={() => {
        try {
          void navigator.clipboard?.writeText(getText());
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        } catch {
          /* ignore */
        }
      }}
      className="h-7 gap-1.5 px-2 text-[11px] font-medium text-white/70 hover:bg-white/10 hover:text-white"
    >
      {copied ? (
        <>
          <Check className="size-3" /> {l.copied}
        </>
      ) : (
        <>
          <Copy className="size-3" /> {l.copy}
        </>
      )}
    </Button>
  );
}

function CodeLabel() {
  return useLabels().code;
}

function nodeToText(node: ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(nodeToText).join("");
  if (typeof node === "object" && "props" in node) {
    const props = (node as { props?: { children?: ReactNode } }).props;
    return nodeToText(props?.children);
  }
  return "";
}

export interface MarkdownProps {
  children: string;
  className?: string;
  /**
   * Optional typeset styling. When provided, the container becomes a
   * `.typeset` element with the chosen preset + rhythm overrides. When
   * undefined, the container falls back to the package's `ai-prose` class
   * (the look every chat shipped with before this feature).
   *
   * The consumer app typically wires this from `config.ui.typeset` via the
   * parent component. Passing it directly is supported for callers that
   * want to bypass config plumbing (custom renderers, tests).
   */
  typeset?: TypesetConfig;
  /**
   * When false, the syntax-highlight plugin is skipped. Defaults to true
   * (highlights are on). Consumers wire this from `config.ui.enableCodeHighlight`.
   */
  enableCodeHighlight?: boolean;
  /**
   * When false, the per-code-block Copy button is omitted. Defaults to
   * true. Consumers wire this from `config.ui.enableCopyButtons`.
   */
  enableCopyButtons?: boolean;
  /**
   * When false, images on other sites show as links instead of loading.
   * Defaults to true. Wired from `config.ui.enableRemoteImages`.
   */
  enableRemoteImages?: boolean;
  /** Your own components, merged over the defaults. Wired from `config.ui.markdownComponents`. */
  components?: MarkdownComponents;
}

/**
 * Resolves which CSS class + inline style the markdown container should use.
 * Pure function, exported for unit tests.
 */
export function typesetClassName(typeset: TypesetConfig | undefined): string {
  if (!typeset || typeset.enabled === false) {
    // Legacy look. Keep the same class so existing snapshots stay stable.
    return cn("ai-prose", "text-[0.9375rem] leading-relaxed");
  }
  const presetClass =
    typeset.preset && typeset.preset !== "default" ? `typeset-${typeset.preset}` : "typeset";
  return cn(presetClass, "text-[var(--typeset-size)]");
}

export function typesetInlineStyle(typeset: TypesetConfig | undefined): CSSProperties | undefined {
  if (!typeset || typeset.enabled === false) return undefined;
  const vars: Record<string, string | number> = {};
  if (typeset.size) vars["--typeset-size"] = typeset.size;
  if (typeof typeset.leading === "number") vars["--typeset-leading"] = typeset.leading;
  if (typeset.flow) vars["--typeset-flow"] = typeset.flow;
  if (typeset.fontBody) vars["--typeset-font-body"] = typeset.fontBody;
  if (typeset.fontHeading) vars["--typeset-font-heading"] = typeset.fontHeading;
  if (typeset.fontMono) vars["--typeset-font-mono"] = typeset.fontMono;
  return Object.keys(vars).length > 0 ? (vars as CSSProperties) : undefined;
}

export const Markdown = memo(function Markdown({
  children,
  className,
  typeset,
  enableCodeHighlight = true,
  enableCopyButtons = true,
  enableRemoteImages = true,
  components,
}: MarkdownProps) {
  const containerClass = typesetClassName(typeset);
  const containerStyle = typesetInlineStyle(typeset);
  const deferred = useDeferredValue(children);
  const source = useMemo(() => markHardBreaks(deferred), [deferred]);
  // Kept between tokens: with new functions React would build the whole reply
  // again each time, which loses the reader's text selection.
  const elements = useMemo<MarkdownComponents>(
    () => ({
      p: ({ children }) => <p className="my-2.5">{children}</p>,
      a: ({ children, href }) => (
        <a
          href={href}
          target="_blank"
          rel="noreferrer noopener"
          className="font-medium text-primary underline decoration-primary/30 underline-offset-2 transition-colors hover:decoration-primary"
        >
          {children}
        </a>
      ),
      img: ({ src, alt }) => (
        <img
          src={src}
          alt={alt ?? ""}
          loading="lazy"
          className="my-2 h-auto max-h-80 max-w-full rounded-xl border border-border object-contain"
        />
      ),
      ul: ({ children }) => (
        <ul className="my-2.5 list-disc space-y-1 pl-5 marker:text-muted-foreground">
          {children}
        </ul>
      ),
      ol: ({ children }) => (
        <ol className="my-2.5 list-decimal space-y-1 pl-5 marker:text-muted-foreground">
          {children}
        </ol>
      ),
      li: ({ children }) => <li className="pl-1">{children}</li>,
      h1: ({ children }) => (
        <h1 className="mb-2 mt-4 text-lg font-semibold tracking-tight">
          {children}
        </h1>
      ),
      h2: ({ children }) => (
        <h2 className="mb-2 mt-4 text-base font-semibold tracking-tight">
          {children}
        </h2>
      ),
      h3: ({ children }) => (
        <h3 className="mb-1.5 mt-3 text-sm font-semibold tracking-tight">
          {children}
        </h3>
      ),
      blockquote: ({ children }) => (
        <blockquote className="my-3 rounded-r-md border-l-2 border-primary/40 bg-primary/5 py-1 pl-3 text-muted-foreground">
          {children}
        </blockquote>
      ),
      hr: () => <hr className="my-4 border-border" />,
      table: ({ children }) => (
        <div className="my-3 overflow-x-auto rounded-lg border border-border">
          <table className="w-full border-collapse text-sm">{children}</table>
        </div>
      ),
      thead: ({ children }) => (
        <thead className="bg-muted/60">{children}</thead>
      ),
      th: ({ children }) => (
        <th className="border-b border-border px-3 py-2 text-left font-semibold">
          {children}
        </th>
      ),
      td: ({ children }) => (
        <td className="border-b border-border/60 px-3 py-2 align-top">
          {children}
        </td>
      ),
      code: ({ className: cls, children, ...props }) => {
        const lang = /^language-(.+)$/.exec(cls ?? "")?.[1];
        if (!lang) {
          return (
            <code
              className="rounded-md border border-border/70 bg-muted/70 px-1.5 py-0.5 font-mono text-[0.85em] text-foreground"
              {...props}
            >
              {children}
            </code>
          );
        }
        return (
          <code className={cn("hljs", cls)} {...props}>
            {enableCodeHighlight && lang !== NO_LANGUAGE
              ? highlight(nodeToText(children), lang).map(({ value, className }, index) =>
                  className ? <span key={index} className={className}>{value}</span> : value,
                )
              : children}
          </code>
        );
      },
      pre: ({ children }) => {
        const lang = extractLang(children);
        return (
          <div className="group/code my-3 overflow-hidden rounded-xl border border-border bg-[var(--chat-code-bg)] shadow-sm">
            <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.03] px-3 py-1.5">
              <span className="font-mono text-[11px] font-medium uppercase tracking-wide text-white/70">
                {lang || <CodeLabel />}
              </span>
              {enableCopyButtons && (
                <CopyButton getText={() => nodeToText(children)} />
              )}
            </div>
            <pre className="overflow-x-auto px-4 py-3 text-[0.8125rem] leading-relaxed text-[color:var(--chat-code-fg)] [&_code]:bg-transparent [&_code]:p-0">
              {children}
            </pre>
          </div>
        );
      },
      ...components,
    }),
    [components, enableCodeHighlight, enableCopyButtons],
  );
  return (
    <div
      className={cn(containerClass, className)}
      style={containerStyle}
    >
      <TanStackMarkdown
        extensions={enableRemoteImages ? EXTENSIONS : EXTENSIONS_WITHOUT_REMOTE_IMAGES}
        frontmatter={false}
        headingIds={false}
        urlTransform={decodeAmpersands}
        components={elements}
      >
        {source}
      </TanStackMarkdown>
    </div>
  );
});

function extractLang(children: ReactNode): string {
  // <pre><code class="language-ts">…
  const child = Array.isArray(children) ? children[0] : children;
  const cls =
    (child &&
      typeof child === "object" &&
      "props" in child &&
      (child as { props?: { className?: string } }).props?.className) ||
    "";
  const m = /language-([\w-]+)/.exec(cls);
  return m && m[1] !== NO_LANGUAGE ? m[1] : "";
}
