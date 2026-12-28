import { Separator as SeparatorPrimitive } from "@base-ui/react/separator";
import { forwardRef, type ElementRef } from "react";
import { cn } from "../../lib/utils.js";
import type { PartProps } from "./types.js";

export const Separator = forwardRef<
  ElementRef<typeof SeparatorPrimitive>,
  PartProps<typeof SeparatorPrimitive>
>(({ className, orientation = "horizontal", ...props }, ref) => (
  <SeparatorPrimitive
    ref={ref}
    orientation={orientation}
    className={cn(
      "shrink-0 bg-border",
      orientation === "horizontal" ? "h-px w-full" : "h-full w-px",
      className,
    )}
    {...props}
  />
));
Separator.displayName = "Separator";