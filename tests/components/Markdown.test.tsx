import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";

import { Markdown } from "../../src/components/chat/Markdown.js";

function renderMarkdown(source: string, enableCodeHighlight = true) {
  return render(
    <Markdown enableCodeHighlight={enableCodeHighlight}>{source}</Markdown>,
  ).container;
}

describe("Markdown", () => {
  it("renders GFM tables, task lists and links", () => {
    const root = renderMarkdown(
      "| a | b |\n| - | - |\n| 1 | 2 |\n\n- [x] done\n\n[docs](https://example.com)",
    );
    expect(root.querySelectorAll("td")).toHaveLength(2);
    expect(root.querySelector('input[type="checkbox"]')).toBeChecked();
    expect(root.querySelector("a")).toHaveAttribute("href", "https://example.com");
  });

  it("keeps language classes and highlight tokens on code blocks", () => {
    const root = renderMarkdown("```ts\nconst a = 1;\n```");
    expect(root.querySelector("code.language-ts.hljs")).toBeInTheDocument();
    expect(root.querySelector(".hljs-keyword")).toHaveTextContent("const");
  });

  it.each([
    ["bash", "echo hi # note", ".hljs-comment"],
    ["python", 'print("hi")', ".hljs-string"],
    ["json", '{"a": 1}', ".hljs-number"],
    ["tsx", "const a = <b />;", ".hljs-keyword"],
    ["sql", "SELECT 1", ".hljs-keyword"],
    ["yml", "a: 1 # note", ".hljs-comment"],
  ])("highlights %s and keeps the code as written", (lang, code, token) => {
    const root = renderMarkdown(`\`\`\`${lang}\n${code}\n\`\`\``);
    expect(root.querySelector(token)).toBeInTheDocument();
    expect(root.querySelector("pre")?.textContent?.trim()).toBe(code);
  });

  it.each([
    ["no language", "```\n<b>a</b>\n```", true],
    ["an unknown language", "```nope\n<b>a</b>\n```", true],
    ["highlighting off", "```ts\n<b>a</b>\n```", false],
  ])("shows a block with %s as plain code", (_name, source, highlight) => {
    const root = renderMarkdown(source, highlight);
    expect(root.querySelector("pre code.hljs")).toHaveTextContent("<b>a</b>");
    expect(root.querySelector("pre code span")).toBeNull();
    expect(root.querySelector("pre code")).not.toHaveClass("border");
  });

  it("renders formatting HTML", () => {
    const root = renderMarkdown(
      "Press <kbd>K</kbd>, H<sub>2</sub>O\n\n<details><summary>More</summary>Body</details>",
    );
    expect(root.querySelector("kbd")).toHaveTextContent("K");
    expect(root.querySelector("sub")).toHaveTextContent("2");
    expect(root.querySelector("details > summary")).toHaveTextContent("More");
  });

  // Both plugin lists must apply the same schema.
  it.each([true, false])(
    "renders only elements and attributes from the schema (highlight: %s)",
    (highlight) => {
      const root = renderMarkdown(
        '<form><button>Label</button></form>\n\n<p>Text <strong style="color: red" data-custom="1">bold</strong></p>',
        highlight,
      );
      expect(root.querySelector("form, button")).toBeNull();
      expect(root).toHaveTextContent("Label");
      const strong = root.querySelector("strong");
      expect(strong).toHaveTextContent("bold");
      expect(strong?.getAttributeNames()).toEqual([]);
    },
  );

  it("keeps the elements of a reply while it grows, and with them the text selection", () => {
    const { container, rerender } = render(<Markdown>{"First.\n\n- one"}</Markdown>);
    const before = [...container.querySelectorAll("p, li")];
    rerender(<Markdown>{"First.\n\n- one\n- two\n\nLast."}</Markdown>);
    const after = [...container.querySelectorAll("p, li")];
    expect(after).toHaveLength(4);
    expect(after[0]).toBe(before[0]);
    expect(after[1]).toBe(before[1]);
  });
});
