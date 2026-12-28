/**
 * The full chat panel — header + message list + composer.
 * Drop this into any layout and you get a complete chat experience.
 */
import type { CSSProperties, ReactNode } from "react";
import { TooltipProvider } from "../ui/tooltip.js";
import { ChatHeader } from "./ChatHeader.js";
import { ChatComposer } from "./ChatComposer.js";
import { MessageList } from "./MessageList.js";
import { cn } from "../../lib/utils.js";
import type { ChatConfig, ChatLayout, ChatPosition } from "../../types/chat.js";
import type { MessageInputProps } from "./MessageInput.js";
import {
  ChatProvider,
  useChatSettings,
  useOptionalChatSettings,
} from "./ChatProvider.js";

export interface ChatPanelProps extends ChatSurfaceProps {
  /** Inline config. Mutate at runtime via `useChat().updateConfig`. */
  config: ChatConfig;
}

/** Each of these wins over the option with the same name in `config.ui`. */
interface ChatSurfaceProps {
  /** `panel` (default) is a card; `floating` is a fixed corner widget. */
  layout?: ChatLayout;
  /** Corner of the `floating` layout. */
  position?: ChatPosition;
  /** Override the default header render. */
  renderHeader?: () => ReactNode;
  /** Rendered above the composer. */
  renderFooter?: () => ReactNode;
  /** Override the composer's send button. */
  renderSendButton?: MessageInputProps["renderSendButton"];
  /** Extra className on the outer container. */
  className?: string;
  /** Extra className on the inner content wrapper of both the message list
   *  and composer (merged over the default `max-w-3xl` via tailwind-merge).
   *  Use this to let the conversation use more horizontal space in wide
   *  layouts, e.g. `contentClassName="max-w-5xl"`. */
  contentClassName?: string;
  /** Extra style. */
  style?: CSSProperties;
  /** Hide the header entirely. */
  hideHeader?: boolean;
  /** Hide the composer entirely (render a read-only viewer). */
  hideComposer?: boolean;
}

/**
 * One-shot: ChatProvider + TooltipProvider + layout shell + Header +
 * MessageList + Composer. For full control, compose the primitives
 * yourself and only wrap with <ChatProvider config={…} />.
 */
export function ChatPanel({ config, ...surface }: ChatPanelProps): ReactNode {
  // If a parent already provided a ChatProvider (we are nested), use it
  // and skip the internal one — otherwise the form mutates the outer
  // engine but the header/list/composer inside this panel read from the
  // inner engine, and the two would silently diverge. When there's no
  // parent provider we create one so the panel works standalone too.
  const outer = useOptionalChatSettings();
  const tree = (
    <TooltipProvider delayDuration={200}>
      <ChatSurface {...surface} />
    </TooltipProvider>
  );
  if (outer) return tree;
  return <ChatProvider config={config}>{tree}</ChatProvider>;
}

const LAYOUTS: Record<ChatLayout, string> = {
  panel: "flex h-full w-full flex-col overflow-hidden rounded-2xl surface-elevated app-mesh",
  floating:
    "fixed z-40 flex w-[min(420px,calc(100vw-2.5rem))] h-[min(660px,calc(100vh-2.5rem))] flex-col overflow-hidden rounded-2xl surface-elevated app-mesh",
  fullpage: "flex h-full w-full flex-col app-mesh",
};

const CORNERS: Record<ChatPosition, string> = {
  "bottom-right": "bottom-5 right-5",
  "bottom-left": "bottom-5 left-5",
  "top-right": "top-5 right-5",
  "top-left": "top-5 left-5",
};

/** The panel without its provider: reads the look and the slots from `config.ui`. */
function ChatSurface({
  className,
  style,
  renderSendButton,
  contentClassName,
  hideHeader = false,
  hideComposer = false,
  ...props
}: ChatSurfaceProps) {
  const ui = useChatSettings().config.ui ?? {};
  const layout = props.layout ?? ui.layout ?? "panel";
  const position = props.position ?? ui.position ?? "bottom-right";
  const renderHeader = props.renderHeader ?? (hideHeader ? undefined : ui.renderHeader);
  const renderFooter = props.renderFooter ?? ui.renderFooter;

  const accent = ui.accentColor && {
    "--primary": ui.accentColor,
    "--ring": ui.accentColor,
    // Black or white text, whichever reads on the accent.
    "--primary-foreground": "oklch(from var(--primary) clamp(0, (0.62 - l) * 1000, 1) 0 0)",
  };

  return (
    <div
      className={cn(
        LAYOUTS[layout],
        layout === "floating" && CORNERS[position],
        // The app's own `.dark` tokens, applied to this panel only.
        (ui.theme === "dark" || ui.theme === "light") && ui.theme,
        ui.className,
        className,
      )}
      data-chat-panel=""
      style={
        {
          height: ui.height,
          width: ui.width,
          fontFamily: ui.fontFamily,
          ...accent,
          ...style,
        } as CSSProperties
      }
      data-density={ui.density ?? "comfortable"}
      data-theme={ui.theme ?? "system"}
    >
      {renderHeader ? renderHeader() : hideHeader ? null : <ChatHeader />}
      <MessageList contentClassName={contentClassName} />
      {renderFooter?.()}
      {hideComposer ? null : (
        <ChatComposer
          contentClassName={contentClassName}
          renderSendButton={renderSendButton}
        />
      )}
    </div>
  );
}
