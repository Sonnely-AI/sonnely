import type { ComponentProps } from "react";
import { cn } from "../lib/cn.ts";

export type TableProps = ComponentProps<"table">;

/** A native data table with shared cell and column heading styles. */
export function Table({ className, ...props }: TableProps) {
  return <table className={cn("data-table", className)} {...props} />;
}
