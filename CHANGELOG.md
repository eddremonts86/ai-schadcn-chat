# Changelog

This package follows [Semantic Versioning](https://semver.org). From 1.0.0, a change that can break an app only comes in a major version. The public API is what the package entry points export, the `ui` options in the README, the CSS files in `exports` and the `--chat-*` variables. Class names inside the components are not part of it.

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
