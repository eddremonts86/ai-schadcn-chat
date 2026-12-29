/**
 * What replies use and TanStack Markdown leaves out: a few HTML tags,
 * character references, `www.` and email links, and images as links.
 *
 * HTML is never inserted as such. The tags below become Markdown nodes without
 * their attributes, and everything else shows as the text that it is.
 */
import type { InlineNode, MarkdownExtension } from "@tanstack/markdown";
import { isRemote } from "./remote-images.js";

const FORMAT_TAG =
  /<(b|strong|i|em|u|s|del|ins|mark|small|q|kbd|samp|var|sub|sup)(?:\s[^<>]*)?>/iy;
const LINE_BREAK = /<br\s*\/?>/iy;
const COMMENT = /<!--[\s\S]*?-->/y;
/** Enough for formatted text, and it bounds the work on tags that never close. */
const MAX_TAG_LENGTH = 2_000;

const match = (pattern: RegExp, source: string, index: number) => {
  pattern.lastIndex = index;
  return pattern.exec(source);
};

/** `<br>`, `<kbd>` and the other formatting tags. Comments are left out. */
export const htmlTags: MarkdownExtension = {
  name: "chat-html-tags",
  inlineParser: {
    markers: "<",
    parse({ source, index, parseInline }) {
      const lineBreak = match(LINE_BREAK, source, index);
      if (lineBreak) return { length: lineBreak[0].length, node: { type: "break" } };
      const comment = match(COMMENT, source, index);
      if (comment) return { length: comment[0].length, node: { type: "text", value: "" } };

      const open = match(FORMAT_TAG, source, index);
      if (!open) return undefined;
      const tagName = open[1].toLowerCase();
      const rest = source.slice(index + open[0].length, index + MAX_TAG_LENGTH);
      const end = rest.toLowerCase().indexOf(`</${tagName}>`);
      if (end < 0) return undefined;
      return {
        length: open[0].length + end + tagName.length + 3,
        node: {
          type: "inlineComponent",
          name: tagName,
          tagName,
          attributes: {},
          children: parseInline(rest.slice(0, end)),
        },
      };
    },
  },
};

/** `<details>` with its `<summary>`. While a reply streams, it shows before it is closed. */
export const htmlDetails: MarkdownExtension = {
  name: "chat-html-details",
  parseBlock({ lines, index, parseBlocks, consume }) {
    const open = /^ {0,3}<details(\s+open)?[^<>]*>/i.exec(lines[index]);
    if (!open) return undefined;
    let depth = 0;
    let end = index;
    for (; end < lines.length; end++) {
      depth += lines[end].match(/<details[\s>]/gi)?.length ?? 0;
      depth -= lines[end].match(/<\/details>/gi)?.length ?? 0;
      if (depth <= 0) break;
    }
    consume(Math.min(end + 1, lines.length) - index);
    const inside = lines
      .slice(index, end + 1)
      .join("\n")
      .slice(open[0].length)
      .replace(/<\/details>\s*$/i, "");
    const summary = /^\s*<summary[^<>]*>([\s\S]*?)<\/summary>/i.exec(inside);
    return {
      type: "callout",
      kind: "details",
      // The browser's own word when there is no summary.
      title: summary ? summary[1].replace(/<[^<>]*>|\*\*|`/g, "").trim() : "Details",
      open: Boolean(open[1]),
      children: parseBlocks(summary ? inside.slice(summary[0].length) : inside),
    };
  },
};

const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0", copy: "©", reg: "®",
  trade: "™", hellip: "…", mdash: "—", ndash: "–", lsquo: "‘", rsquo: "’", ldquo: "“",
  rdquo: "”", laquo: "«", raquo: "»", bull: "•", middot: "·", deg: "°", plusmn: "±",
  times: "×", divide: "÷", ne: "≠", le: "≤", ge: "≥", asymp: "≈", infin: "∞", euro: "€",
  pound: "£", cent: "¢", sect: "§", para: "¶", larr: "←", uarr: "↑", rarr: "→", darr: "↓",
  harr: "↔", rArr: "⇒", check: "✓",
};
const REFERENCE = /&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z]+));/iy;

/** `&copy;`, `&#8594;`. A name that is not in the list stays as written. */
export const characterReferences: MarkdownExtension = {
  name: "chat-character-references",
  inlineParser: {
    markers: "&",
    parse({ source, index }) {
      const found = match(REFERENCE, source, index);
      if (!found) return undefined;
      const [text, decimal, hex, name] = found;
      const code = decimal ? Number(decimal) : parseInt(hex ?? "0", 16);
      const value = name ? NAMED[name] : code > 0 && code <= 0x10ffff && String.fromCodePoint(code);
      return value ? { length: text.length, node: { type: "text", value } } : undefined;
    },
  },
};

const BARE_LINK =
  /(?<![\p{L}\p{N}_./@:-])(?:www\.[^\s<>()[\]]*[^\s<>()[\].,;:!?'"*_~]|[\w.+-]{1,64}@[a-z\d-]+(?:\.[a-z\d-]+)*\.[a-z]{2,})/giu;

function linkText(value: string): InlineNode[] {
  const nodes: InlineNode[] = [];
  let end = 0;
  for (const { 0: text, index } of value.matchAll(BARE_LINK)) {
    if (index > end) nodes.push({ type: "text", value: value.slice(end, index) });
    const href = /^www\./i.test(text) ? `http://${text}` : `mailto:${text}`;
    nodes.push({ type: "link", href, children: [{ type: "text", value: text }] });
    end = index + text.length;
  }
  if (end === 0) return [{ type: "text", value }];
  if (end < value.length) nodes.push({ type: "text", value: value.slice(end) });
  return nodes;
}

/** Replaces each node outside a link by what `change` returns, at any depth. */
function mapNodes(
  nodes: InlineNode[],
  change: (node: InlineNode, inLink: boolean) => InlineNode[],
  inLink = false,
): InlineNode[] {
  return nodes.flatMap((node) =>
    "children" in node
      ? [{ ...node, children: mapNodes(node.children, change, inLink || node.type === "link") }]
      : change(node, inLink),
  );
}

/** `www.example.com` and `me@example.com`. Addresses with http(s) have their own extension. */
export const bareLinks: MarkdownExtension = {
  name: "chat-bare-links",
  transformInline: (nodes) =>
    mapNodes(nodes, (node, inLink) =>
      node.type === "text" && !inLink ? linkText(node.value) : [node],
    ),
};

/** Images on other sites as links, so a reply makes no request until the reader opens one. */
export const remoteImagesAsLinks: MarkdownExtension = {
  name: "chat-remote-images-as-links",
  transformInline: (nodes) =>
    mapNodes(nodes, (node, inLink) => {
      if (node.type !== "image" || !isRemote(node.src)) return [node];
      const text: InlineNode = { type: "text", value: node.alt || node.src };
      return inLink ? [text] : [{ type: "link", href: node.src, children: [text] }];
    }),
};

/**
 * Two spaces at the end of a line are a line break. The parser trims lines
 * before any extension sees them, so this turns them into the form it knows.
 */
export function markHardBreaks(source: string): string {
  if (!/ {2}\r?\n/.test(source)) return source;
  let fence = "";
  const lines = source.split(/\r?\n/);
  return lines
    .map((line, i) => {
      const marker = /^[\s>]*(?:(?:[-*+]|\d+[.)])\s+)*(`{3,}|~{3,})/.exec(line)?.[1];
      if (marker && !fence) fence = marker;
      else if (marker?.startsWith(fence) && /^[\s>]*[`~]+\s*$/.test(line)) fence = "";
      const isText = !marker && !fence && !/^\s*#|\|/.test(line);
      return isText && / {2}$/.test(line) && line.trim() && lines[i + 1]?.trim()
        ? `${line.trimEnd()}\\`
        : line;
    })
    .join("\n");
}
