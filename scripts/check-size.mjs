#!/usr/bin/env node
// scripts/check-size.mjs
//
// Bundles <ChatPanel /> from dist/ the way an app would, and fails when what
// loads with the page grows past the limit. React is left out: the app has it.
// Raise LIMIT_KB on purpose, in the pull request that needs it.

import { gzipSync } from "node:zlib";
import { resolve } from "node:path";
import { build } from "vite";

const LIMIT_KB = Number(process.env.SIZE_LIMIT_KB ?? 260);
const dist = resolve(import.meta.dirname, "../dist/index.js");
const entry = "virtual:size-entry";

const result = await build({
  configFile: false,
  logLevel: "error",
  define: { "process.env.NODE_ENV": '"production"' },
  plugins: [
    {
      name: "size-entry",
      // Vite turns the entry into a path under the project root.
      resolveId: (id) => (id.endsWith(entry) ? entry : null),
      load: (id) =>
        id === entry ? `export { ChatPanel } from ${JSON.stringify(dist)};` : null,
    },
  ],
  build: {
    write: false,
    minify: true,
    lib: { entry, formats: ["es"], fileName: "chat" },
    rollupOptions: { external: [/^react($|\/)/, /^react-dom($|\/)/] },
  },
});

const chunks = [result].flat()[0].output.filter((o) => o.type === "chunk");
const byName = new Map(chunks.map((c) => [c.fileName, c]));
const initial = new Set();
const visit = (name) => {
  if (initial.has(name) || !byName.has(name)) return;
  initial.add(name);
  byName.get(name).imports.forEach(visit);
};
chunks.filter((c) => c.isEntry).forEach((c) => visit(c.fileName));

const kb = (list) =>
  list.reduce((sum, c) => sum + gzipSync(c.code).length, 0) / 1024;
const first = kb(chunks.filter((c) => initial.has(c.fileName)));
const later = kb(chunks.filter((c) => !initial.has(c.fileName)));

console.log(
  `check-size: ChatPanel loads ${first.toFixed(1)} KB gzip (limit ${LIMIT_KB}), plus ${later.toFixed(1)} KB on demand`,
);
if (first > LIMIT_KB) {
  console.error("check-size: over the limit");
  process.exit(1);
}
