# Moving from 0.3.x to 1.0

Most apps need the first step only. TypeScript reports the third.

## 1. Styles

With Tailwind 4, import `tailwind.css` instead of `styles.css`, in your main CSS file and after Tailwind:

```css
@import "tailwindcss";
@import "@edd_remonts/ai-schadcn-chat/tailwind.css";
```

If you had an `@source` line for this package, you can remove it.

Your shadcn/ui variables must hold complete colors, such as `--primary: oklch(0.52 0.2 35)`. If yours hold bare numbers, see [Theming](../README.md#theming).

If you had copied `.surface-elevated`, `.grad-primary`, `.glow-primary`, `.hljs-*` or similar rules from the demo, remove them. The package has them now.

## 2. Options that now work

These options of `config.ui` used to have no effect. If your config sets one, check that you want it: `layout`, `position`, `height`, `width`, `className`, `renderHeader`, `renderFooter`, `renderMessage`, `enableMarkdown`, `showTokenCount`, `accentColor`, `fontFamily`, `density` and `theme`.

`renderMessage` now receives a second argument. Call it for the messages you do not want to change:

```tsx
const renderMessage = (msg, defaultRender) =>
  msg.role === "assistant" ? <MyBubble message={msg} /> : defaultRender();
```

## 3. Removed names

| Before | Now |
| --- | --- |
| `ui.enableEdit` | `ui.enableEditAndResend` |
| `ui.enableMdx` | Remove it. MDX was never supported |
| `ReactNodeLike` | `ReactNode` from React |

## 4. Behavior to know about

- **HTML in replies.** Only the tags and attributes in the default schema of `rehype-sanitize` are kept. Inline styles and custom classes are removed.
- **Page theme.** The chat no longer switches the page to dark when the system is dark. Set the `dark` class yourself if you relied on it. If your app has its own switch, hide the one in the header with `ui.showThemeToggle: false`.
- **Code without a language.** Blocks that do not name their language are plain text. Before, the language was guessed.
- **Tools.** A tool handler that never ran to the end of the conversation may do so now, because calls and results reach the model correctly. Check handlers with side effects.

## 5. Translations

If you replaced the English texts by other means, use `ui.labels` instead. See [Languages](../README.md#languages).
