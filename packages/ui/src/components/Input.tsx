import type { ComponentProps } from "react";
import { cn, fieldSurface } from "../lib/cn.ts";

export type InputProps = Omit<ComponentProps<"input">, "children"> & {
  /** Marks the value as refused, visibly and through `aria-invalid`. */
  invalid?: boolean;
};

/**
 * A single-line text field. Name it with a `Label` or `aria-label`.
 * @design packages/design-system/design.md#layout-and-effects
 */
export function Input({ invalid = false, className, ...props }: InputProps) {
  return (
    <input
      aria-invalid={invalid || undefined}
      className={cn(fieldSurface, "min-h-10.5 px-3 py-2", className)}
      {...props}
    />
  );
}
