import { cn } from "../lib/cn.ts";
import { searchControlIcon } from "../lib/icons.tsx";
import { Input, type InputProps } from "./Input.tsx";

export type SearchFieldProps = Omit<InputProps, "type"> & {
  /** Extra utilities for the field's outer frame. */
  className?: string;
};

/** A search input with its leading search affordance in one framed control. Name it with `aria-label` or surrounding text. */
export function SearchField({ className, ...inputProps }: SearchFieldProps) {
  return (
    <label
      data-search-field
      className={cn(
        "flex h-9 items-center gap-2 rounded-md border border-input bg-background px-3 text-muted-foreground transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30",
        className,
      )}
    >
      {searchControlIcon()}
      <Input type="search" className="min-w-0 flex-1 border-0! bg-transparent! px-0! shadow-none focus-visible:border-transparent focus-visible:ring-0" {...inputProps} />
    </label>
  );
}
