import type { ComponentProps } from "react";
import { cn, fieldSurface } from "../lib/cn.ts";

export type SelectProps = ComponentProps<"select"> & {
  /** Marks the selected value as refused, visibly and through aria-invalid. */
  invalid?: boolean;
};

const pickerIndicator = [
  "appearance-none pe-9 bg-no-repeat",
  "bg-[linear-gradient(45deg,transparent_39%,var(--foreground)_42%_58%,transparent_61%),linear-gradient(-45deg,transparent_39%,var(--foreground)_42%_58%,transparent_61%)]",
  "[background-size:7px_7px] [background-position:right_18px_center,right_12px_center]",
  "rtl:[background-position:left_12px_center,left_18px_center]",
  "forced-colors:appearance-auto forced-colors:bg-none forced-colors:pe-3",
];

/**
 * Selects one or more options using the browser's native picker. Name it with a label.
 * @design packages/design-system/design.md#layout-and-effects
 */
export function Select({ invalid = false, className, multiple, size, ...props }: SelectProps) {
  const single = !multiple && (size ?? 1) <= 1;
  return (
    <select
      aria-invalid={invalid || undefined}
      className={cn(fieldSurface, "min-h-10.5 px-3 py-2", className, single && pickerIndicator)}
      multiple={multiple}
      size={size}
      {...props}
    />
  );
}
