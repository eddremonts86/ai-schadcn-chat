# Changelog

This package follows [Semantic Versioning](https://semver.org). From 1.0.0, a change that can break an app only comes in a major version, except for the ones listed in 2.1.0. The public API is what the package entry points export, the `ui` options in the README, the CSS files in `exports` and the `--chat-*` variables. Class names inside the components are not part of it.

## 2.1.0

Replies are rendered with [TanStack Markdown](https://tanstack.com/markdown) instead of `react-markdown`. Apps that do not use `ui.markdownComponents` or the `Markdown` component have nothing to change, but some replies look different: see the [migration guide](./docs/migration-2.1.md).

### Changed

- `ChatPanel` with its dependencies weighs about 144 KB gzip instead of 243.
- **Can break an app:** HTML in replies shows as text, except `<br>`, `<details>` and a few formatting tags. No HTML written by the model is inserted in the page.
- **Can break an app:** `ui.markdownComponents` and the `components` of `Markdown` take the `MarkdownComponents` type, which the package exports. Your components no longer receive `node`.
- **Can break an app:** headings underlined with `===` or `---` and code marked only by indentation are no longer recognised.
- One dependency, `@tanstack/markdown`, replaces `react-markdown`, `remark-gfm`, `rehype-raw` and `rehype-sanitize`.

### Fixed

- Bold text next to Chinese, Japanese or Korean characters.
- The chat follows the reply after a saved conversation is opened, and opens it at its end. A reader who scrolls up during a reply stays there; sending a message takes them back to the end.
- Deleting a conversation also removes it from the browser's storage. Deleting the open one no longer empties the next one.
- A reply that ends after switching to another conversation is saved in its own.
- Each `persistKey` keeps its own conversations, as documented. Until now all chats on a site shared them. The first chat that loads after the update takes the ones already saved.
- Changing `persistKey` while the chat is open switches to the other history.
- `onError` is called when a conversation cannot be saved, for example because the browser's storage is full.
- Fast replies no longer block the page: tokens that arrive together are rendered together.
- Text selected in a reply stays selected while the rest arrives.

### Added

- The functions in `lib` that read and write conversations take a `persistKey` as their last argument.

## 2.0.0

The components are now built on [Base UI](https://base-ui.com) instead of Radix, like new shadcn/ui projects. Apps that only use `ChatPanel` and its config do not have to change anything. If you use the exported building blocks (`Button`, `Dialog`, `Select`, …), read the [migration guide](./docs/migration-2.0.md).

### Changed

- **Breaking:** the building blocks take Base UI props. `asChild` is now `render`, and the state attributes are `data-open`, `data-checked` and `data-active` instead of `data-state`.
- **Breaking:** `DropdownMenuLabel` must be inside a `DropdownMenuGroup`, and `SelectLabel` inside a `SelectGroup`.
- **Breaking:** `SelectValue` shows the raw value unless `Select` gets `items`.
- One dependency, `@base-ui/react`, replaces 14 `@radix-ui` packages.
- `ChatPanel` with its dependencies weighs about 242 KB gzip instead of 218.

### Fixed

- The Docs button in the header has a name for screen readers on narrow screens.
- Menu headings name their group for screen readers.

### Removed

- **Breaking:** `PopoverAnchor`. Pass `anchor` to `PopoverContent`.

## 1.0.0

Brings together everything since 0.3.1, the last version on npm before it. Coming from 0.3.x, read the [migration guide](./docs/migration-1.0.md).

### Security

- HTML in replies is limited to the default schema of `rehype-sanitize`.

### Added

- `ui.labels` and `ui.locale`: every fixed text can be changed. Spanish (`labelsEs`) and Danish (`labelsDa`) are included.
- `tailwind.css`: one import for Tailwind 4 apps.
- `ui.markdownComponents`, `ui.enableRemoteImages` and `ui.showThemeToggle`.
- `position` and `renderSendButton` props on `ChatPanel`.
- `useChatSettings()`: the config and the actions of `useChat()`, without a render on every token.
- Screen readers hear a reply once, when it is complete.

### Changed

- While a reply streams, only its own message renders. With 1,000 messages a token takes about 3 ms instead of 51.
- `ChatPanel` with its dependencies weighs about 218 KB gzip instead of 266.
- Code is highlighted with TanStack Highlight. A block that names no language is plain text.
- The page theme changes only when the reader uses the switch in the header.
- Actions on messages are always visible on touch screens.

### Fixed

- Tool calls work against the OpenAI and Anthropic APIs: the calls go back together with their results.
- `layout`, `position`, `height`, `width`, `className`, `renderHeader`, `renderFooter`, `renderMessage`, `enableMarkdown`, `showTokenCount`, `accentColor`, `fontFamily`, `density` and `theme` in `config.ui` had no effect, or only in the demo.
- With a standard shadcn/ui theme, the reader's own messages, the icons and the code colors were hard or impossible to see.
- The typing dots and the Stop button appear as soon as a message is sent.
- A stream that ends without a finish reason no longer repeats the request.

### Removed

- `ui.enableMdx`, `ui.enableEdit` and the `ReactNodeLike` type.
- Six dependencies that no code used, among them `next-mdx-remote`.

## 0.3.1 and earlier

See the [releases on GitHub](https://github.com/eddremonts86/ai-schadcn-chat/releases).
