// spec/app/models.md, "Story: Filter the catalog"
import { Search } from "lucide-react";
import { Input, type InputProps } from "@repo/ui";

export type SearchFieldProps = Omit<InputProps, "type"> & {
  className?: string;
};

export function SearchField({ className, ...inputProps }: SearchFieldProps) {
  return (
    <label data-search-field="" className={className}>
      <Search size={16} aria-hidden="true" />
      <Input type="search" {...inputProps} />
    </label>
  );
}
