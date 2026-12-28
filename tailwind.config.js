/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ["class"],
  content: ["./src/**/*.{ts,tsx}", "./demo/**/*.{ts,tsx,html}"],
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
          2: "color-mix(in oklab, var(--primary-2) calc(<alpha-value> * 100%), transparent)",
        },
        secondary: {
          DEFAULT: "color-mix(in oklab, var(--secondary) calc(<alpha-value> * 100%), transparent)",
          foreground: "color-mix(in oklab, var(--secondary-foreground) calc(<alpha-value> * 100%), transparent)",
        },
        destructive: {
          DEFAULT: "color-mix(in oklab, var(--destructive) calc(<alpha-value> * 100%), transparent)",
          foreground: "color-mix(in oklab, var(--destructive-foreground) calc(<alpha-value> * 100%), transparent)",
        },
        success: "color-mix(in oklab, var(--success) calc(<alpha-value> * 100%), transparent)",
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
        chat: {
          user: "color-mix(in oklab, var(--chat-user) calc(<alpha-value> * 100%), transparent)",
          assistant: "color-mix(in oklab, var(--chat-assistant) calc(<alpha-value> * 100%), transparent)",
          system: "color-mix(in oklab, var(--chat-system) calc(<alpha-value> * 100%), transparent)",
        },
      },
      borderRadius: {
        xl: "calc(var(--radius) + 4px)",
        lg: "var(--radius)",
        md: "calc(var(--radius) - 4px)",
        sm: "calc(var(--radius) - 8px)",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        "thinking-dot": {
          "0%, 60%, 100%": { opacity: "0.3", transform: "scale(0.85)" },
          "30%": { opacity: "1", transform: "scale(1)" },
        },
        "fade-in": {
          from: { opacity: "0", transform: "translateY(4px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "slide-up": {
          from: { opacity: "0", transform: "translateY(8px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
        "caret-blink": {
          "0%, 50%": { opacity: "1" },
          "50.01%, 100%": { opacity: "0" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "thinking-dot": "thinking-dot 1.4s ease-in-out infinite both",
        "fade-in": "fade-in 200ms ease-out",
        "slide-up": "slide-up 250ms cubic-bezier(0.16, 1, 0.3, 1)",
        "caret-blink": "caret-blink 1s step-end infinite",
      },
    },
  },
  plugins: [],
};