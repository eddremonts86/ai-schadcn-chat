import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { forwardRef, type ElementRef } from "react";
import { cn } from "../../lib/utils.js";
import type { PartProps } from "./types.js";

export const Popover = PopoverPrimitive.Root;
export const PopoverTrigger = PopoverPrimitive.Trigger;

export const PopoverContent = forwardRef<
  ElementRef<typeof PopoverPrimitive.Popup>,
  PartProps<typeof PopoverPrimitive.Popup> &
    Pick<
      PopoverPrimitive.Positioner.Props,
      "anchor" | "side" | "sideOffset" | "align" | "alignOffset"
    >
>(({ className, anchor, side, sideOffset = 4, align = "center", alignOffset, ...props }, ref) => (
  <PopoverPrimitive.Portal>
    <PopoverPrimitive.Positioner
      className="isolate z-50"
      anchor={anchor}
      side={side}
      sideOffset={sideOffset}
      align={align}
      alignOffset={alignOffset}
    >
      <PopoverPrimitive.Popup
        ref={ref}
        className={cn(
          "w-72 rounded-md border bg-popover p-4 text-popover-foreground shadow-md outline-none",
          className,
        )}
        {...props}
      />
    </PopoverPrimitive.Positioner>
  </PopoverPrimitive.Portal>
));
PopoverContent.displayName = "PopoverContent";