import { useState } from "react";
import { Package, Sparkles } from "lucide-react";
import { GithubIcon } from "./icons/GithubIcon";
import { Menu, X } from "lucide";
import {
  Button,
  buttonVariants,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@edd_remonts/ai-schadcn-chat/components";
import { cn } from "@edd_remonts/ai-schadcn-chat/lib";
import { NAV_LINKS, NPM_URL, REPO_URL } from "../content/site";
import { useScrollToId } from "../hooks/useScrollToId";
import { Morph } from "./MorphIcon";

export function SiteNav() {
  const scrollToId = useScrollToId();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 border-b border-border/60 bg-background/70 backdrop-blur-xl supports-[backdrop-filter]:bg-background/55">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <a href="#top" className="flex items-center gap-2.5 font-semibold tracking-tight">
          <span className="grid size-8 place-items-center rounded-lg grad-primary text-primary-foreground shadow-sm glow-primary">
            <Sparkles className="size-4" />
          </span>
          ai-schadcn-chat
        </a>

        <nav className="hidden items-center gap-6 text-sm text-muted-foreground sm:flex">
          {NAV_LINKS.map((link) => (
            <button
              key={link.targetId}
              type="button"
              onClick={() => scrollToId(link.targetId)}
              className="transition-colors hover:text-foreground"
            >
              {link.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-1.5">
          <a
            href={NPM_URL}
            target="_blank"
            rel="noreferrer"
            aria-label="View on npm"
            className={cn(
              buttonVariants({ variant: "ghost", size: "icon-sm" }),
              "hidden text-muted-foreground hover:text-foreground sm:inline-flex",
            )}
          >
            <Package className="size-4" />
          </a>
          <a
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            aria-label="View on GitHub"
            className={cn(
              buttonVariants({ variant: "ghost", size: "icon-sm" }),
              "hidden text-muted-foreground hover:text-foreground sm:inline-flex",
            )}
          >
            <GithubIcon className="size-4" />
          </a>
          <Button size="sm" onClick={() => scrollToId("live-demo")} className="gap-1.5">
            Try it live
          </Button>

          {/* Mobile: nav links + npm/GitHub collapse into one menu. */}
          <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Open menu"
                  className="text-muted-foreground hover:text-foreground sm:hidden"
                />
              }
            >
              <Morph icon={menuOpen ? X : Menu} className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              {NAV_LINKS.map((link) => (
                <DropdownMenuItem key={link.targetId} onClick={() => scrollToId(link.targetId)}>
                  {link.label}
                </DropdownMenuItem>
              ))}
              <DropdownMenuItem render={<a href={NPM_URL} target="_blank" rel="noreferrer" />}>
                <Package className="size-3.5" /> npm
              </DropdownMenuItem>
              <DropdownMenuItem render={<a href={REPO_URL} target="_blank" rel="noreferrer" />}>
                <GithubIcon className="size-3.5" /> GitHub
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}

