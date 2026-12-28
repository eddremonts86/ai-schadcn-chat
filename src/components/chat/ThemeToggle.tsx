/**
 * ThemeToggle — a small, dependency-free light/dark switch.
 *
 * Toggles the `.dark` class on <html>, persists the choice to localStorage
 * (key: `ai-schadcn-theme`), and leaves the page as the app set it until the
 * reader uses the switch. Animated sun/moon crossfade. Safe to render anywhere; it manages the
 * document class itself so it works without a theme provider.
 */
import { Moon, Sun } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useLabels } from "../../hooks/useLabels.js";
import { Button } from "../ui/button.js";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "../ui/tooltip.js";

const STORAGE_KEY = "ai-schadcn-theme";

type Theme = "light" | "dark";

function storedTheme(): Theme | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === "light" || stored === "dark" ? stored : null;
  } catch {
    return null;
  }
}

function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.style.colorScheme = theme;
}

export function ThemeToggle({ className }: { className?: string }) {
  const l = useLabels();
  const [theme, setTheme] = useState<Theme>("light");

  useEffect(() => {
    const stored = storedTheme();
    if (stored) applyTheme(stored);
    setTheme(document.documentElement.classList.contains("dark") ? "dark" : "light");
  }, []);

  const toggle = useCallback(() => {
    setTheme((prev) => {
      const next: Theme = prev === "dark" ? "light" : "dark";
      applyTheme(next);
      try {
        localStorage.setItem(STORAGE_KEY, next);
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const isDark = theme === "dark";

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={toggle}
            aria-label={isDark ? l.switchToLight : l.switchToDark}
            className={["relative", className].filter(Boolean).join(" ")}
          />
        }
      >
        <Sun
          className="size-4 rotate-0 scale-100 transition-all duration-300 dark:-rotate-90 dark:scale-0"
        />
        <Moon
          className="absolute size-4 rotate-90 scale-0 transition-all duration-300 dark:rotate-0 dark:scale-100"
        />
      </TooltipTrigger>
      <TooltipContent>{isDark ? l.lightMode : l.darkMode}</TooltipContent>
    </Tooltip>
  );
}
