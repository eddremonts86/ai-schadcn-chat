# Moving from 2.0 to 2.1

Version 2.1 renders replies with [TanStack Markdown](https://tanstack.com/markdown) instead of `react-markdown`. The options, the texts, the styles and the rest of the components are the same.

## 1. If you use `ui.markdownComponents` or `<Markdown components>`

| Before | Now |
| --- | --- |
| `import type { Components } from "react-markdown"` | `import type { MarkdownComponents } from "@edd_remonts/ai-schadcn-chat"` |
| Components receive `node` | There is no `node`. The props of the element (`href`, `className`, `children`, …) are the same |
| `code` receives its tokens as `children`, and the class `hljs` | `code` receives the code as text, and only the class `language-…` |

If your app imports `react-markdown` or its plugins, add them to its own `package.json`: they no longer come with this package.

## 2. What looks different in replies

- **HTML.** `<br>`, `<details>` with `<summary>`, and formatting tags such as `<b>`, `<kbd>` or `<sub>` work, without their attributes. Other tags, such as `<div>`, `<img>` or `<a>`, show as text. The [README](../README.md#what-replies-can-contain) has the full list.
- **Headings** need `#`. A line of `===` under a title shows as text, and `---` is always a rule.
- **Code** needs a fence. Indented text is a paragraph.
- **Links** can use `http`, `https`, `mailto` and `tel`.

If a system prompt of yours asks the model for HTML, ask for Markdown instead.
