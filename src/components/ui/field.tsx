import type { ReactNode } from "react";
import { cn } from "../../lib/utils.js";

/** A form control inside its own label, so the two are linked without ids. */
export function Field({
  label,
  hint,
  className,
  children,
}: {
  label: string;
  hint?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={cn("block space-y-1.5", className)}>
      <span className="flex items-center gap-1.5 text-xs font-medium leading-none text-muted-foreground">
        {label}
        {hint && <span className="font-normal">· {hint}</span>}
      </span>
      {children}
    </label>
  );
}
