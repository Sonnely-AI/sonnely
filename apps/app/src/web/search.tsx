// spec/app/models.md, "Story: Filter the catalog"
import { Search } from "lucide-react";
import { Input, cn, type InputProps } from "@repo/ui";

export type SearchFieldProps = Omit<InputProps, "type"> & {
  inputClassName?: string;
};

export function SearchField({ className, inputClassName, ...inputProps }: SearchFieldProps) {
  return (
    <div className={cn("relative min-w-0", className)} data-search-field="">
      <Input type="search" className={cn("ps-9", inputClassName)} {...inputProps} />
      <Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
    </div>
  );
}
