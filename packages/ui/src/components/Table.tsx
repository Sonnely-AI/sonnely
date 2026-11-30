import type { ComponentProps } from "react";
import { cn } from "../lib/cn.ts";

export type TableProps = ComponentProps<"table"> & {
  /** Turns rows into labeled cards on narrow screens. Set data-label on each cell. */
  mobileCards?: boolean;
};

const cells = "[&_:where(th,td)]:border-b [&_:where(th,td)]:border-border [&_:where(th,td)]:px-[11px] [&_:where(th,td)]:py-[13px] [&_:where(th,td)]:whitespace-nowrap [&_:where(tbody_tr:last-child>*)]:border-b-0";
const columnHeading = "[&_:where(thead_th)]:font-mono [&_:where(thead_th)]:text-[11px] [&_:where(thead_th)]:font-540 [&_:where(thead_th)]:tracking-table-heading [&_:where(thead_th)]:text-muted-foreground [&_:where(thead_th)]:uppercase";

const cards = [
  "[@media(width<=720px)]:block",
  "[@media(width<=720px)]:[&_thead]:sr-only",
  "[@media(width<=720px)]:[&_tbody]:grid [@media(width<=720px)]:[&_tbody]:gap-2.5",
  "[@media(width<=720px)]:[&_tbody_tr]:grid [@media(width<=720px)]:[&_tbody_tr]:gap-1 [@media(width<=720px)]:[&_tbody_tr]:rounded-sm [@media(width<=720px)]:[&_tbody_tr]:border [@media(width<=720px)]:[&_tbody_tr]:border-border [@media(width<=720px)]:[&_tbody_tr]:bg-card [@media(width<=720px)]:[&_tbody_tr]:px-3.5 [@media(width<=720px)]:[&_tbody_tr]:py-3",
  "[@media(width<=720px)]:[&_:is(th,td)]:flex [@media(width<=720px)]:[&_:is(th,td)]:min-w-0 [@media(width<=720px)]:[&_:is(th,td)]:flex-wrap [@media(width<=720px)]:[&_:is(th,td)]:items-baseline [@media(width<=720px)]:[&_:is(th,td)]:justify-between [@media(width<=720px)]:[&_:is(th,td)]:gap-x-3 [@media(width<=720px)]:[&_:is(th,td)]:gap-y-1",
  "[@media(width<=720px)]:[&_:is(th,td)]:border-0 [@media(width<=720px)]:[&_:is(th,td)]:px-0 [@media(width<=720px)]:[&_:is(th,td)]:py-[3px] [@media(width<=720px)]:[&_:is(th,td)]:text-start [@media(width<=720px)]:[&_:is(th,td)]:whitespace-normal [@media(width<=720px)]:[&_:is(th,td)]:[overflow-wrap:anywhere]",
  "[@media(width<=720px)]:[&_[data-label]]:before:shrink-0 [@media(width<=720px)]:[&_[data-label]]:before:font-mono [@media(width<=720px)]:[&_[data-label]]:before:text-[11px] [@media(width<=720px)]:[&_[data-label]]:before:font-semibold [@media(width<=720px)]:[&_[data-label]]:before:tracking-table-heading",
  "[@media(width<=720px)]:[&_[data-label]]:before:text-muted-foreground [@media(width<=720px)]:[&_[data-label]]:before:uppercase [@media(width<=720px)]:[&_[data-label]]:before:content-[attr(data-label)] [@media(width<=720px)]:[&_th[scope=row]]:-order-1",
];

/**
 * A native data table with shared cell and column heading styles.
 * @design packages/design-system/design.md#layout-and-effects
 */
export function Table({ className, mobileCards = false, ...props }: TableProps) {
  return <table className={cn("w-full border-collapse text-start text-[13px]", cells, columnHeading, mobileCards && cards, className)} {...props} />;
}
