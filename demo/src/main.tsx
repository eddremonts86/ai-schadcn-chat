import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "@edd_remonts/ai-schadcn-chat/surfaces.css";
import "./globals.css";
// shadcn/typeset — markdown styling system. The playground's "Markdown
// preset" form field lets each chat switch between the official shadcn
// presets (chat, docs, reading, compact, large) at runtime. Both files
// are optional; consumers who don't set config.ui.typeset still get the
// legacy `ai-prose` look.
import "@edd_remonts/ai-schadcn-chat/typeset.css";
import "@edd_remonts/ai-schadcn-chat/typeset-presets.css";

// The chat leaves the page theme alone until the reader uses its switch.
if (matchMedia("(prefers-color-scheme: dark)").matches) {
  document.documentElement.classList.add("dark");
}

const rootEl = document.getElementById("root");
if (!rootEl) {
  throw new Error("Root element #root not found in index.html");
}

ReactDOM.createRoot(rootEl).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);