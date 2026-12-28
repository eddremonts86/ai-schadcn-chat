import type { ComponentPropsWithoutRef, ElementType } from "react";

/** Props of a Base UI part. Its `className` can also be a function, which `cn` would silently drop. */
export type PartProps<Part extends ElementType> = Omit<
  ComponentPropsWithoutRef<Part>,
  "className"
> & { className?: string };
