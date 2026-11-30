import type { ComponentProps } from "react";
import { cn, fieldSurface } from "../lib/cn.ts";

export type SelectProps = ComponentProps<"select"> & {
  /** Marks the selected value as refused, visibly and through aria-invalid. */
  invalid?: boolean;
};

/** Selects one or more options using the browser's native picker. Name it with a label. */
export function Select({ invalid = false, className, ...props }: SelectProps) {
  return <select aria-invalid={invalid || undefined} className={cn(fieldSurface, "min-h-10.5 px-3 py-2", className)} {...props} />;
}
