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
});
