import type { ComponentProps } from "react";
import { cn } from "../lib/cn.ts";

export type TableProps = ComponentProps<"table">;

const cells = "[&_:where(th,td)]:border-b [&_:where(th,td)]:border-border [&_:where(th,td)]:px-[11px] [&_:where(th,td)]:py-[13px] [&_:where(th,td)]:whitespace-nowrap [&_:where(tbody_tr:last-child>*)]:border-b-0";
const columnHeading = "[&_:where(thead_th)]:font-mono [&_:where(thead_th)]:text-[11px] [&_:where(thead_th)]:font-[540] [&_:where(thead_th)]:tracking-[0.07em] [&_:where(thead_th)]:text-muted-foreground [&_:where(thead_th)]:uppercase";

/** A native data table with shared cell and column heading styles. */
export function Table({ className, ...props }: TableProps) {
  return <table className={cn("w-full border-collapse text-start text-[13px]", cells, columnHeading, className)} {...props} />;
}
