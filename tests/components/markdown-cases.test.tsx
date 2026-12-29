/**
 * How each piece of Markdown that models write ends up on the page. The
 * snapshot has one line of HTML per case, without classes or the copy button:
 * read it when it changes, because readers will see the difference.
 */
import { expect, it } from "vitest";
import { render } from "@testing-library/react";
import { Markdown } from "../../src/components/chat/Markdown.js";

const cases: Record<string, string> = {
  headings: "# A\n\n## B\n\n### C",
  "underlined heading (not supported)": "Title\n===\n\nOther\n---",
  "line break with two spaces": "one  \ntwo",
  "line break with a backslash": "one\\\ntwo",
  "line break in a list": "- one  \n  two\n- three",
  "line break in a quote": "> one  \n> two",
  "two spaces after a heading": "# T  \ntext",
  "two spaces in code": "```\none  \ntwo\n```\n\nout  \nside",
  "soft line break": "one\ntwo",
  "bare links": "See https://example.com/a?b=1, www.example.com and me@example.com.",
  "bare links in emphasis": "**https://a.com/x** and (https://a.com/y).",
  "address inside a link or code": "[www.a.com](https://b.com) `me@a.com`",
  "link in angle brackets": "<https://example.com>",
  "reference link": '[doc][1]\n\n[1]: https://example.com "T"',
  "link with parentheses": "[w](https://en.wikipedia.org/wiki/A_(b))",
  "link with an escaped ampersand": "[a](https://a.com/?b=1&amp;c=2)",
  "links that run code": "[x](javascript:alert(1)) [y](JaVaScRiPt:alert(1)) [z](data:text/html,x)",
  mailto: "[m](mailto:a@b.co)",
  image: '![alt](https://example.com/a.png "t")',
  table: "| a | b |\n|:--|--:|\n| **1** | `x` |\n| 2 | 3 |",
  "table with line break": "| a |\n|---|\n| one<br>two |",
  "task list": "- [x] done\n- [ ] to do",
  "nested list": "1. one\n   - a\n     - b\n2. two\n\n   paragraph\n3. three",
  "nested list, four spaces": "- a\n    - b\n        - c",
  "list right after text": "Text:\n- one\n- two",
  "list that starts at 3": "3. three\n4. four",
  "list with blank lines": "- a\n\n- b",
  strikethrough: "~~no~~ and ~one~",
  footnote: "Hello[^1]\n\n[^1]: note",
  emphasis: "**bold**, *italic*, ***both***, __bold__, _italic_, snake_case_name",
  "emphasis next to Chinese": "**重要：**内容",
  escapes: "\\*no\\* 3 * 4 * 5",
  "code span": "`` a`b `` and `<div>`",
  "code block": "```python\nprint('hi')\n```",
  "code block without language": "```\nplain\n```",
  "code block with tildes": "~~~js\nlet a=1\n~~~",
  "code block in a list": "1. step\n\n   ```bash\n   npm i\n   ```\n\n2. next",
  "code block in a quote": "> ```js\n> a  \n> b\n> ```",
  "code block still arriving": "Look:\n\n```js\nconst a = 1",
  "indented code (not supported)": "text\n\n    code\n\nend",
  quote: "> quote\n> - list\n>> double",
  alert: "> [!NOTE]\n> careful",
  rule: "a\n\n---\n\nb",
  math: "$a_1 + b_1$ and $$x^2$$",
  "character references": "&copy; &amp; &lt;b&gt; &rarr; &#8364; &#x20AC;",
  "text that looks like a reference": "AT&T &unknown; R&D;",
  "character reference in code": "`&copy;`\n\n```\n&lt;\n```",
  br: "one<br>two<br/>three",
  kbd: "Press <kbd>Ctrl</kbd>+<kbd>C</kbd>",
  "sub and sup": "H<sub>2</sub>O and x<sup>2</sup>",
  "formatting tags inside each other": '<b>one <i>two</i></b> <strong onclick="x()">three</strong>',
  "formatting tag that never closes": "a <b>open and <kbd>K</kbd>",
  comment: "before <!-- hidden --> after",
  details: "<details><summary>More</summary>\n\nText **inside**\n\n</details>\n\nend",
  "details on one line": "<details open><summary>A</summary>B</details>\n\nend",
  "details still arriving": "<details>\n<summary>More <b>info</b></summary>\n\n- a\n- b",
  "other HTML": '<script>alert(1)</script> <img src=x onerror=alert(1)> <div style="color:red">a</div>',
};

function html(source: string): string {
  const { container } = render(<Markdown>{source}</Markdown>);
  for (const button of container.querySelectorAll("button")) button.remove();
  for (const el of container.querySelectorAll("*")) el.removeAttribute("class");
  return container.firstElementChild!.innerHTML.replace(/\n/g, "⏎");
}

it("renders what models write", () => {
  const lines = Object.entries(cases).map(([name, source]) => `${name}: ${html(source)}`);
  expect(`\n${lines.join("\n")}\n`).toMatchSnapshot();
});

it.each(["<b>", "<b>x</i>", "<details>\n", "&a", "a@a.", "www.", "<!--", "  \n"])(
  "takes no longer than the text is long when %j repeats",
  (piece) => {
    const start = performance.now();
    render(<Markdown>{piece.repeat(20_000 / piece.length)}</Markdown>);
    expect(performance.now() - start).toBeLessThan(2_000);
  },
);
