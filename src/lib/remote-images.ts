/**
 * Rehype plugin that turns images on other sites into links, so a reply makes
 * no request until the reader opens one. Runs after sanitizing.
 */
interface HastNode {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
}

export function rehypeRemoteImagesToLinks() {
  return function transform(node: HastNode, inLink: unknown = false): void {
    if (!node.children) return;
    const insideLink = inLink === true || node.tagName === "a";
    node.children = node.children.flatMap((child) => {
      // Alternative files of a <picture>; its <img> is handled below.
      if (child.tagName === "source") return [];
      const src = String(child.properties?.src ?? "");
      if (child.tagName !== "img" || !isRemote(src)) {
        transform(child, insideLink);
        return [child];
      }
      const text: HastNode = { type: "text", value: String(child.properties?.alt || src) };
      if (insideLink) return [text];
      return [{ type: "element", tagName: "a", properties: { href: src }, children: [text] }];
    });
  };
}

/** True for any URL with its own host, `//host/path` included. */
function isRemote(src: string): boolean {
  const base = globalThis.location?.href ?? "http://localhost";
  try {
    return new URL(src, base).origin !== new URL(base).origin;
  } catch {
    return true;
  }
}
