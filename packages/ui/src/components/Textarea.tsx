import type { ComponentProps } from "react";
import { cn, fieldSurface } from "../lib/cn.ts";

export type TextareaProps = Omit<ComponentProps<"textarea">, "children"> & {
  /** Marks the value as refused, visibly and through `aria-invalid`. */
  invalid?: boolean;
};

/**
 * A text field of several lines that grows with what it holds. Name it with a `Label` or `aria-label`.
 * @design packages/design-system/design.md#layout-and-effects
 */
export function Textarea({ invalid = false, className, ...props }: TextareaProps) {
  return (
    <textarea
      aria-invalid={invalid || undefined}
      className={cn(fieldSurface, "field-sizing-content min-h-10.5 resize-y px-3 py-2", className)}
      {...props}
    />
  );
}
