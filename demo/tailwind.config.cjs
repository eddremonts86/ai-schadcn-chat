// Tailwind resolves relative `content` globs against `process.cwd()`,
// NOT against this config file's directory. That cwd differs across
// the ways this config gets loaded: `pnpm demo` from the repo root
// (cwd = repo root), `vite build --config demo/vite.config.ts` from
// inside the Docker build (cwd may be /app or /app/demo), etc. Plain
// relative strings like "./src/**" or "../src/**" are therefore
// ambiguous and can silently resolve to the wrong directory (or one
// outside the repo entirely), which drops every class used only in
// demo/src from the generated CSS. `__dirname` inside a CommonJS
// config loaded via require() is always this file's own directory
// (demo/), regardless of cwd, so anchor every glob to it explicitly.
const path = require("node:path");

const config = {
  darkMode: ["class"],
  content: [
    path.join(__dirname, "index.html"),
    path.join(__dirname, "src/**/*.{ts,tsx}"),
    // Package source sub-trees, anchored the same way.
    path.join(__dirname, "../src/components/**/*.{ts,tsx}"),
    path.join(__dirname, "../src/hooks/**/*.{ts,tsx}"),
    path.join(__dirname, "../src/lib/**/*.{ts,tsx}"),
    path.join(__dirname, "../src/providers/**/*.{ts,tsx}"),
    path.join(__dirname, "../src/types/**/*.{ts,tsx}"),
    path.join(__dirname, "../src/utils/**/*.{ts,tsx}"),
    path.join(__dirname, "../src/index.ts"),
    path.join(__dirname, "../src/index.tsx"),
  ],
  theme: {
    container: {
      center: true,
      padding: "1rem",
    },
    extend: {
      colors: {
        border: "color-mix(in oklab, var(--border) calc(<alpha-value> * 100%), transparent)",
        input: "color-mix(in oklab, var(--input) calc(<alpha-value> * 100%), transparent)",
        ring: "color-mix(in oklab, var(--ring) calc(<alpha-value> * 100%), transparent)",
        background: "color-mix(in oklab, var(--background) calc(<alpha-value> * 100%), transparent)",
        foreground: "color-mix(in oklab, var(--foreground) calc(<alpha-value> * 100%), transparent)",
        primary: {
          DEFAULT: "color-mix(in oklab, var(--primary) calc(<alpha-value> * 100%), transparent)",
          foreground: "color-mix(in oklab, var(--primary-foreground) calc(<alpha-value> * 100%), transparent)",
        },
        secondary: {
          DEFAULT: "color-mix(in oklab, var(--secondary) calc(<alpha-value> * 100%), transparent)",
          foreground: "color-mix(in oklab, var(--secondary-foreground) calc(<alpha-value> * 100%), transparent)",
        },
        destructive: {
          DEFAULT: "color-mix(in oklab, var(--destructive) calc(<alpha-value> * 100%), transparent)",
          foreground: "color-mix(in oklab, var(--destructive-foreground) calc(<alpha-value> * 100%), transparent)",
        },
        muted: {
          DEFAULT: "color-mix(in oklab, var(--muted) calc(<alpha-value> * 100%), transparent)",
          foreground: "color-mix(in oklab, var(--muted-foreground) calc(<alpha-value> * 100%), transparent)",
        },
        accent: {
          DEFAULT: "color-mix(in oklab, var(--accent) calc(<alpha-value> * 100%), transparent)",
          foreground: "color-mix(in oklab, var(--accent-foreground) calc(<alpha-value> * 100%), transparent)",
        },
        popover: {
          DEFAULT: "color-mix(in oklab, var(--popover) calc(<alpha-value> * 100%), transparent)",
          foreground: "color-mix(in oklab, var(--popover-foreground) calc(<alpha-value> * 100%), transparent)",
        },
        card: {
          DEFAULT: "color-mix(in oklab, var(--card) calc(<alpha-value> * 100%), transparent)",
          foreground: "color-mix(in oklab, var(--card-foreground) calc(<alpha-value> * 100%), transparent)",
        },
        success: "color-mix(in oklab, var(--success) calc(<alpha-value> * 100%), transparent)",
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      fontFamily: {
        sans: ["var(--font-sans)"],
        display: ["var(--font-display)"],
        mono: ["var(--font-mono)"],
      },
      keyframes: {
        "thinking-dot": {
          "0%, 80%, 100%": { opacity: "0.3" },
          "40%": { opacity: "1" },
        },
        "fade-in": {
          from: { opacity: "0" },
          to: { opacity: "1" },
        },
        "slide-up": {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "caret-blink": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0" },
        },
        "caret-flash": {
          "0%": { opacity: "0" },
          "20%": { opacity: "1" },
          "100%": { opacity: "0" },
        },
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        "message-in": {
          "0%": { opacity: "0", transform: "translateY(6px) scale(0.98)" },
          "100%": { opacity: "1", transform: "translateY(0) scale(1)" },
        },
        shimmer: {
          "0%": { "background-position": "-200% 0" },
          "100%": { "background-position": "200% 0" },
        },
      },
      animation: {
        "thinking-dot": "thinking-dot 1.4s ease-in-out infinite both",
        "thinking-dot-2": "thinking-dot 1.4s ease-in-out infinite both 0.2s",
        "thinking-dot-3": "thinking-dot 1.4s ease-in-out infinite both 0.4s",
        "fade-in": "fade-in 200ms ease-out both",
        "slide-up": "slide-up 200ms ease-out both",
        "caret-blink": "caret-blink 1s ease-in-out infinite",
        "caret-flash": "caret-flash 700ms ease-out",
        "accordion-down": "accordion-down 200ms ease-out",
        "accordion-up": "accordion-up 200ms ease-out",
        "message-in": "message-in 180ms ease-out both",
      },
    },
  },
  plugins: [],
};

module.exports = config;
