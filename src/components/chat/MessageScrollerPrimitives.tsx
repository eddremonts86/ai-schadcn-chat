/**
 * Local MessageScroller primitives — API-compatible with the base-rhea
 * wrapper that consumes `@shadcn/react/message-scroller`.
 *
 * The upstream `@shadcn/react` package is a workspace-only package in the
 * `shadcn-ui/ui` monorepo and is not published to npm. To keep this library
 * installable without forcing consumers to run the unpublished dep, we
 * inline a minimal subset of the primitives here:
 *
 *   - `Provider`         — owns the scroll state for the subtree
 *   - `Root`             — outer flex container
 *   - `Viewport`         — scrollable area (sticky-bottom auto-scroll)
 *   - `Content`          — flex column of items
 *   - `Item`             — registers each row + scroll-anchor slot
 *   - `Button`           — jump-to-start / jump-to-end button (visibility via `active`)
 *   - hooks: `useMessageScroller`, `useMessageScrollerScrollable`,
 *            `useMessageScrollerVisibility`
 *
 * This implementation intentionally covers only the behaviours the base-rhea
 * styled components rely on (auto-scroll, jump-to-end, scroll-anchor on last
 * item, viewport visibility). Anything more advanced is left to consumers.
 */
"use client";

import * as React from "react";

/* -------------------------------------------------------------------------- */
/* Types                                                                      */
/* -------------------------------------------------------------------------- */

export type MessageScrollerDefaultScrollPosition = "start" | "end";

export type MessageScrollerScrollAlign = "start" | "center" | "end";

export interface MessageScrollerScrollOptions {
  align?: MessageScrollerScrollAlign;
  behavior?: ScrollBehavior;
}

export interface MessageScrollerVisibilityState {
  /** True when the last registered item is in view at the bottom edge. */
  atEnd: boolean;
  /** True when the first registered item is in view at the top edge. */
  atStart: boolean;
}

export interface MessageScrollerProviderProps {
  autoScroll?: boolean;
  defaultScrollPosition?: MessageScrollerDefaultScrollPosition;
  scrollEdgeThreshold?: number;
  scrollPreviousItemPeek?: number;
  scrollMargin?: number;
  /**
   * Opaque signal that changes whenever the last message's content
   * changes (new token, edit, or appended child). The provider uses
   * it as the dep for the auto-scroll effect so that streaming
   * re-runs the effect without a global store subscription.
   *
   * Most callers pass `messages.at(-1)?.id ?? ""` (or any
   * monotonically-changing value) — anything that React can compare
   * with Object.is.
   */
  contentSignal?: string | number;
  children?: React.ReactNode;
}

export interface MessageScrollerProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "children"> {
  children?: React.ReactNode;
}

export interface MessageScrollerViewportProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "children"> {
  children?: React.ReactNode;
}

export interface MessageScrollerContentProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "children"> {
  children?: React.ReactNode;
}

export interface MessageScrollerItemProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "children"> {
  id?: string;
  scrollAnchor?: boolean;
  children?: React.ReactNode;
}

export interface MessageScrollerButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  direction?: "start" | "end";
  render?: React.ReactElement;
  children?: React.ReactNode;
}

interface RegisteredMessage {
  id: string;
  element: HTMLElement | null;
  scrollAnchor?: boolean;
}

interface MessageScrollerState {
  viewportEl: HTMLElement | null;
  scrollHeight: number;
  scrollTop: number;
  viewportHeight: number;
  autoScroll: boolean;
}

/** Distance from the bottom of what is visible to the bottom of the content. */
const distanceToEnd = (el: HTMLElement) => el.scrollHeight - el.scrollTop - el.clientHeight;

type Listener = () => void;

class ScrollerStore {
  private state: MessageScrollerState = {
    viewportEl: null,
    scrollHeight: 0,
    scrollTop: 0,
    viewportHeight: 0,
    autoScroll: false,
  };
  private listeners = new Set<Listener>();

  getState = (): MessageScrollerState => this.state;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  setState = (partial: Partial<MessageScrollerState>): void => {
    this.state = { ...this.state, ...partial };
    for (const l of this.listeners) l();
  };
}

const VisibilityContext = React.createContext<{
  registerMessage: (msg: RegisteredMessage) => () => void;
  stateStore: ScrollerStore;
  scrollToIndex: (index: number, opts?: MessageScrollerScrollOptions) => void;
  scrollToEnd: (opts?: MessageScrollerScrollOptions) => void;
  scrollToStart: (opts?: MessageScrollerScrollOptions) => void;
  scrollToMessage: (id: string, opts?: MessageScrollerScrollOptions) => void;
  /** Keeps the end in view if the reader is there. For when the content grows. */
  follow: () => void;
  /** Takes note of where the reader has scrolled to. */
  trackReader: (viewport: HTMLElement) => void;
} | null>(null);

function useScrollerContext() {
  const ctx = React.useContext(VisibilityContext);
  if (!ctx) {
    throw new Error(
      "MessageScroller primitives must be used within MessageScrollerProvider.",
    );
  }
  return ctx;
}

/* -------------------------------------------------------------------------- */
/* Provider                                                                   */
/* -------------------------------------------------------------------------- */

export function MessageScrollerProvider(props: MessageScrollerProviderProps) {
  const {
    autoScroll = false,
    defaultScrollPosition = "end",
    scrollEdgeThreshold = 4,
    contentSignal = "",
    children,
  } = props;

  const stateStoreRef = React.useRef<ScrollerStore | null>(null);
  if (stateStoreRef.current === null) stateStoreRef.current = new ScrollerStore();

  const messagesRef = React.useRef<RegisteredMessage[]>([]);
  const initialScrollDoneRef = React.useRef(false);

  const registerMessage = React.useCallback((msg: RegisteredMessage) => {
    messagesRef.current = [...messagesRef.current, msg];
    return () => {
      messagesRef.current = messagesRef.current.filter((m) => m.id !== msg.id);
    };
  }, []);

  const scrollToIndex = React.useCallback(
    (index: number, opts: MessageScrollerScrollOptions = {}) => {
      const vp = stateStoreRef.current!.getState().viewportEl;
      if (!vp) return;
      const item = messagesRef.current[index];
      if (!item?.element) return;
      const top = item.element.offsetTop;
      const align = opts.align ?? "start";
      let target = top;
      if (align === "end") target = top + item.element.offsetHeight - vp.clientHeight;
      else if (align === "center")
        target = top + item.element.offsetHeight / 2 - vp.clientHeight / 2;
      target = Math.max(0, target);
      // Use the modern scrollTo() when available (real browsers, jsdom
      // for testing). Fall back to setting scrollTop directly because
      // jsdom's pre-24 implementations did not implement scrollTo.
      if (typeof vp.scrollTo === "function") {
        vp.scrollTo({ top: target, behavior: opts.behavior ?? "smooth" });
      } else {
        vp.scrollTop = target;
      }
    },
    [],
  );

  // Whether the reader is at the end, and so wants to see new content. Kept
  // here and not measured when content arrives: by then the end has moved.
  const atEndRef = React.useRef(defaultScrollPosition === "end");
  const lastScrollTopRef = React.useRef(0);

  const scrollToEnd = React.useCallback((opts: MessageScrollerScrollOptions = {}) => {
    const vp = stateStoreRef.current!.getState().viewportEl;
    if (!vp) return;
    atEndRef.current = true;
    // The end of the content, not of the last item: there is padding below it.
    if (typeof vp.scrollTo === "function") {
      vp.scrollTo({ top: vp.scrollHeight, behavior: opts.behavior ?? "smooth" });
    } else {
      vp.scrollTop = vp.scrollHeight;
    }
  }, []);

  const trackReader = React.useCallback(
    (vp: HTMLElement) => {
      const movedUp = vp.scrollTop < lastScrollTopRef.current;
      lastScrollTopRef.current = vp.scrollTop;
      if (distanceToEnd(vp) <= scrollEdgeThreshold) atEndRef.current = true;
      // Only moving up leaves the end. Content that grows, or a smooth scroll
      // on its way down, also puts distance in between.
      else if (movedUp) atEndRef.current = false;
    },
    [scrollEdgeThreshold],
  );

  const follow = React.useCallback(() => {
    const vp = stateStoreRef.current!.getState().viewportEl;
    if (!autoScroll || !vp || !atEndRef.current) return;
    if (distanceToEnd(vp) > 0) scrollToEnd({ behavior: "auto" });
  }, [autoScroll, scrollToEnd]);

  const scrollToStart = React.useCallback(
    (opts?: MessageScrollerScrollOptions) =>
      scrollToIndex(0, { align: "start", ...opts }),
    [scrollToIndex],
  );

  const scrollToMessage = React.useCallback(
    (id: string, opts?: MessageScrollerScrollOptions) => {
      const idx = messagesRef.current.findIndex((m) => m.id === id);
      if (idx >= 0) scrollToIndex(idx, opts);
    },
    [scrollToIndex],
  );

  // Initial scroll to default position on mount + once the viewport is set.
  React.useEffect(() => {
    const store = stateStoreRef.current!;
    const unsubscribe = store.subscribe(() => {
      const s = store.getState();
      if (!s.viewportEl || initialScrollDoneRef.current) return;
      // Wait one frame for content to layout.
      requestAnimationFrame(() => {
        if (initialScrollDoneRef.current) return;
        if (defaultScrollPosition === "end") scrollToEnd({ behavior: "auto" });
        else scrollToStart({ behavior: "auto" });
        initialScrollDoneRef.current = true;
      });
    });
    return unsubscribe;
  }, [defaultScrollPosition, scrollToEnd, scrollToStart]);

  // Track autoScroll toggle in store so the Viewport effect can re-evaluate.
  React.useEffect(() => {
    stateStoreRef.current!.setState({ autoScroll });
  }, [autoScroll]);

  // Follow the reply as `contentSignal` changes (new token, edit, or a new
  // message), one frame later, when the new content has its layout. Content
  // also grows without a signal, when an image loads or a long reply finishes
  // rendering: `Content` observes its own size for that.
  React.useEffect(() => {
    const raf = requestAnimationFrame(follow);
    return () => cancelAnimationFrame(raf);
  }, [contentSignal, follow]);

  const ctxValue = React.useMemo(
    () => ({
      registerMessage,
      stateStore: stateStoreRef.current!,
      scrollToIndex,
      scrollToEnd,
      scrollToStart,
      scrollToMessage,
      follow,
      trackReader,
    }),
    [registerMessage, scrollToIndex, scrollToEnd, scrollToStart, scrollToMessage, follow, trackReader],
  );

  return (
    <VisibilityContext.Provider value={ctxValue}>
      {children}
    </VisibilityContext.Provider>
  );
}

/* -------------------------------------------------------------------------- */
/* Public hooks                                                               */
/* -------------------------------------------------------------------------- */

export function useMessageScroller() {
  const { scrollToEnd, scrollToStart, scrollToMessage } = useScrollerContext();
  return React.useMemo(
    () => ({
      scrollToEnd,
      scrollToStart,
      scrollToMessage,
    }),
    [scrollToEnd, scrollToStart, scrollToMessage],
  );
}

export function useMessageScrollerScrollable(): MessageScrollerState {
  const { stateStore } = useScrollerContext();
  return React.useSyncExternalStore(
    stateStore.subscribe,
    stateStore.getState,
    stateStore.getState,
  );
}

export function useMessageScrollerVisibility(): MessageScrollerVisibilityState {
  const { stateStore } = useScrollerContext();
  // Cached snapshot — useSyncExternalStore requires stable refs between
  // calls when the underlying state hasn't changed.
  const cachedRef = React.useRef<MessageScrollerVisibilityState>({
    atEnd: false,
    atStart: true,
  });
  return React.useSyncExternalStore(
    stateStore.subscribe,
    () => {
      const s = stateStore.getState();
      const distance = s.scrollHeight - s.scrollTop - s.viewportHeight;
      const atEnd = distance < 32;
      const atStart = s.scrollTop < 32;
      const prev = cachedRef.current;
      if (prev.atEnd === atEnd && prev.atStart === atStart) return prev;
      const next = { atEnd, atStart };
      cachedRef.current = next;
      return next;
    },
    () => ({ atEnd: false, atStart: true }),
  );
}

/* -------------------------------------------------------------------------- */
/* Root                                                                       */
/* -------------------------------------------------------------------------- */

const Root = React.forwardRef<HTMLDivElement, MessageScrollerProps>(function (
  { children, ...rest },
  ref,
) {
  return (
    <div ref={ref} {...rest}>
      {children}
    </div>
  );
});

/* -------------------------------------------------------------------------- */
/* Viewport                                                                   */
/* -------------------------------------------------------------------------- */

const Viewport = React.forwardRef<HTMLDivElement, MessageScrollerViewportProps>(
  function ({ children, onScroll, ...rest }, ref) {
    const internalRef = React.useRef<HTMLDivElement | null>(null);
    const setRefs = React.useCallback(
      (node: HTMLDivElement | null) => {
        internalRef.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) {
          (ref as React.MutableRefObject<HTMLDivElement | null>).current = node;
        }
      },
      [ref],
    );
    const { stateStore, trackReader } = useScrollerContext();

    // Register viewport in store.
    React.useEffect(() => {
      const node = internalRef.current;
      if (!node) return;
      stateStore.setState({
        viewportEl: node,
        scrollHeight: node.scrollHeight,
        scrollTop: node.scrollTop,
        viewportHeight: node.clientHeight,
      });
      return () => stateStore.setState({ viewportEl: null });
    }, [stateStore]);

    // Observe scroll + resize. The Content component is responsible
    // for content-driven events (new messages, streaming deltas);
    // the MutationObserver on the viewport was removed in the
    // scroll-flicker fix because it fired on every character
    // appended during streaming, which re-rendered all
    // useSyncExternalStore consumers (Header, JumpButton) and
    // caused visible scroll position drift.
    React.useLayoutEffect(() => {
      const node = internalRef.current;
      if (!node) return;

      const update = () =>
        stateStore.setState({
          scrollHeight: node.scrollHeight,
          scrollTop: node.scrollTop,
          viewportHeight: node.clientHeight,
        });

      const onScroll = () => {
        trackReader(node);
        update();
      };
      node.addEventListener("scroll", onScroll, { passive: true });
      const ro = new ResizeObserver(update);
      ro.observe(node);

      // Initial measurement.
      update();

      return () => {
        node.removeEventListener("scroll", onScroll);
        ro.disconnect();
      };
    }, [stateStore, trackReader]);

    return (
      <div
        ref={setRefs}
        onScroll={(e) => {
          onScroll?.(e);
        }}
        {...rest}
      >
        {children}
      </div>
    );
  },
);

/* -------------------------------------------------------------------------- */
/* Content                                                                    */
/* -------------------------------------------------------------------------- */

const Content = React.forwardRef<HTMLDivElement, MessageScrollerContentProps>(
  function Content({ children, ...rest }, ref) {
    const internalRef = React.useRef<HTMLDivElement | null>(null);
    const { stateStore, follow } = useScrollerContext();
    const firstChildRef = React.useRef<Element | null>(null);

    const setRefs = React.useCallback(
      (node: HTMLDivElement | null) => {
        internalRef.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) {
          (ref as React.MutableRefObject<HTMLDivElement | null>).current = node;
        }
      },
      [ref],
    );

    // Older messages added above the first one push it down. The browser keeps
    // the reader's place by itself, except at the very top, where they would
    // end up looking at the oldest of the new messages.
    React.useLayoutEffect(() => {
      const node = internalRef.current;
      const viewport = stateStore.getState().viewportEl;
      const previous = firstChildRef.current;
      const first = node?.firstElementChild ?? null;
      firstChildRef.current = first;
      if (!viewport || viewport.scrollTop > 8) return;
      if (!(previous instanceof HTMLElement) || !(first instanceof HTMLElement)) return;
      if (previous === first || !node!.contains(previous)) return;
      viewport.scrollTop += previous.offsetTop - first.offsetTop;
    }, [children, stateStore]);

    // Runs at most once per frame, however many tokens arrive.
    React.useEffect(() => {
      const node = internalRef.current;
      if (!node) return;
      const ro = new ResizeObserver(() => {
        follow();
        const viewport = stateStore.getState().viewportEl;
        if (!viewport) return;
        stateStore.setState({
          scrollHeight: viewport.scrollHeight,
          scrollTop: viewport.scrollTop,
          viewportHeight: viewport.clientHeight,
        });
      });
      ro.observe(node);
      return () => ro.disconnect();
    }, [follow, stateStore]);

    return (
      <div ref={setRefs} {...rest}>
        {children}
      </div>
    );
  },
);

/* -------------------------------------------------------------------------- */
/* Item                                                                       */
/* -------------------------------------------------------------------------- */

const Item = React.forwardRef<HTMLDivElement, MessageScrollerItemProps>(
  function ({ id, scrollAnchor, children, ...rest }, ref) {
    const { registerMessage } = useScrollerContext();
    const internalRef = React.useRef<HTMLDivElement | null>(null);
    const generatedId = React.useId();
    const itemId = id ?? generatedId;
    const setRefs = React.useCallback(
      (node: HTMLDivElement | null) => {
        internalRef.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) {
          (ref as React.MutableRefObject<HTMLDivElement | null>).current = node;
        }
      },
      [ref],
    );

    React.useEffect(() => {
      return registerMessage({
        id: itemId,
        element: internalRef.current,
        scrollAnchor,
      });
    }, [itemId, scrollAnchor, registerMessage]);

    return (
      <div ref={setRefs} {...rest}>
        {children}
      </div>
    );
  },
);

/* -------------------------------------------------------------------------- */
/* Button (jump-to-start / jump-to-end)                                       */
/* -------------------------------------------------------------------------- */

const Button = React.forwardRef<HTMLButtonElement, MessageScrollerButtonProps>(
  function (
    { direction = "end", render, onClick, children, ...rest },
    ref,
  ) {
    const { stateStore, scrollToEnd, scrollToStart } = useScrollerContext();
    const active = useMessageScrollerVisibility();
    const isEnd = direction === "end";
    const isActive = isEnd ? !active.atEnd : !active.atStart;
    // Touch stateStore to ensure re-render when scroll position changes.
    useMessageScrollerScrollable();

    const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
      onClick?.(e);
      if (isEnd) scrollToEnd();
      else scrollToStart();
    };

    if (render) {
      // Slot pattern — clone `render` and inject our props.
      return React.cloneElement(render as React.ReactElement<any>, {
        ref,
        onClick: handleClick,
        "data-active": isActive,
        "data-direction": direction,
        ...rest,
        children: children ?? (render as React.ReactElement<any>).props.children,
      });
    }

    return (
      <button
        ref={ref}
        type="button"
        data-active={isActive}
        data-direction={direction}
        onClick={handleClick}
        {...rest}
      >
        {children}
      </button>
    );
  },
);

/* -------------------------------------------------------------------------- */
/* Public surface (mirror of `@shadcn/react/message-scroller`)                */
/* -------------------------------------------------------------------------- */

export const MessageScroller = {
  Provider: MessageScrollerProvider,
  Root,
  Viewport,
  Content,
  Item,
  Button,
};