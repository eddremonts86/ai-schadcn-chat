/**
 * Syntax highlighting for fenced code blocks, over TanStack Highlight. It emits highlight.js class names (`hljs-keyword`, …),
 * so an app that already themes those keeps its colours.
 *
 * Blocks without a language stay plain: there is no language detection.
 */
import {
  createHighlighter,
  type HighlightTokenClass,
} from "@tanstack/highlight/core";
import { c } from "@tanstack/highlight/languages/c";
import { cpp } from "@tanstack/highlight/languages/cpp";
import { csharp } from "@tanstack/highlight/languages/csharp";
import { css } from "@tanstack/highlight/languages/css";
import { diff } from "@tanstack/highlight/languages/diff";
import { dockerfile } from "@tanstack/highlight/languages/dockerfile";
import { go } from "@tanstack/highlight/languages/go";
import { graphql } from "@tanstack/highlight/languages/graphql";
import { html } from "@tanstack/highlight/languages/html";
import { ini } from "@tanstack/highlight/languages/ini";
import { java } from "@tanstack/highlight/languages/java";
import { js } from "@tanstack/highlight/languages/js";
import { json } from "@tanstack/highlight/languages/json";
import { jsx } from "@tanstack/highlight/languages/jsx";
import { kotlin } from "@tanstack/highlight/languages/kotlin";
import { less } from "@tanstack/highlight/languages/less";
import { lua } from "@tanstack/highlight/languages/lua";
import { makefile } from "@tanstack/highlight/languages/makefile";
import { markdown } from "@tanstack/highlight/languages/markdown";
import { objectivec } from "@tanstack/highlight/languages/objectivec";
import { perl } from "@tanstack/highlight/languages/perl";
import { php } from "@tanstack/highlight/languages/php";
import { powershell } from "@tanstack/highlight/languages/powershell";
import { python } from "@tanstack/highlight/languages/python";
import { r } from "@tanstack/highlight/languages/r";
import { ruby } from "@tanstack/highlight/languages/ruby";
import { rust } from "@tanstack/highlight/languages/rust";
import { scss } from "@tanstack/highlight/languages/scss";
import { shell } from "@tanstack/highlight/languages/shell";
import { sql } from "@tanstack/highlight/languages/sql";
import { swift } from "@tanstack/highlight/languages/swift";
import { toml } from "@tanstack/highlight/languages/toml";
import { ts } from "@tanstack/highlight/languages/ts";
import { tsx } from "@tanstack/highlight/languages/tsx";
import { vbnet } from "@tanstack/highlight/languages/vbnet";
import { vue } from "@tanstack/highlight/languages/vue";
import { yaml } from "@tanstack/highlight/languages/yaml";

export const highlighter = createHighlighter({
  languages: [
    c, cpp, csharp, css, diff, dockerfile, go, graphql, html, ini, java, js,
    json, jsx, kotlin, less, lua, makefile, markdown, objectivec, perl, php,
    powershell, python, r, ruby, rust, scss, shell, sql, swift, toml, ts, tsx,
    vbnet, vue, yaml,
  ],
});

const CLASSES: Record<HighlightTokenClass, string> = {
  attr: "hljs-attr",
  "code-inline": "hljs-code",
  command: "hljs-built_in",
  comment: "hljs-comment",
  deleted: "hljs-deletion",
  function: "hljs-title",
  heading: "hljs-section",
  inserted: "hljs-addition",
  keyword: "hljs-keyword",
  link: "hljs-link",
  literal: "hljs-literal",
  meta: "hljs-meta",
  number: "hljs-number",
  operator: "hljs-operator",
  property: "hljs-attr",
  selector: "hljs-selector-class",
  string: "hljs-string",
  tag: "hljs-name",
  type: "hljs-type",
  variable: "hljs-variable",
};

/** Splits code into its tokens, each with its class. Text without a class has none. */
export function highlight(code: string, lang: string): { value: string; className?: string }[] {
  return highlighter.tokenize(code, { lang }).tokens.map(({ className, value }) => ({
    value,
    className: className && CLASSES[className],
  }));
}
