// spec/app/models.md, "Story: Filter the catalog"
import { Search } from "lucide-react";
import { Input, cn, type InputProps } from "@repo/ui";

export type SearchFieldProps = Omit<InputProps, "type"> & {
  className?: string;
};

export function SearchField({ className, ...inputProps }: SearchFieldProps) {
  return (
    <label
      data-search-field=""
      className={cn("flex min-h-10.5 w-full items-center gap-2 rounded-control border border-input bg-card px-3 text-muted-foreground transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30 forced-colors:focus-within:outline-solid forced-colors:focus-within:outline-2 forced-colors:focus-within:outline-offset-1", className)}
    >
      <Search size={16} aria-hidden="true" />
      <Input type="search" className="min-h-0 min-w-0 flex-1 rounded-none border-0 bg-transparent p-0 shadow-none focus-visible:ring-0 forced-colors:focus-visible:outline-none" {...inputProps} />
    </label>
  );
}
