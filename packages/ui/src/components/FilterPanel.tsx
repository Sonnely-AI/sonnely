import { useId, useState, type ReactNode } from "react";
import { cn } from "../lib/cn.ts";
import { chevronDownControlIcon, slidersHorizontalIcon } from "../lib/icons.tsx";
import { Button } from "./Button.tsx";

export type FilterPanelProps = {
  /** The visible name of the disclosure control. */
  label: string;
  /** How many filters are currently narrowing the results; zero hides the count. */
  active?: number;
  /** Extra utilities for the panel. */
  className?: string;
  /** The filter controls. */
  children: ReactNode;
};

const narrowViewport = "(width <= 720px)";

/** Filter controls that stay visible on wide screens and collapse behind a disclosure control on narrow screens. */
export function FilterPanel({ label, active = 0, className = "", children }: FilterPanelProps) {
  const [open, setOpen] = useState(
    () => typeof window === "undefined" || !window.matchMedia(narrowViewport).matches,
  );
  const bodyId = useId();
  return (
    <div className={cn("rounded-lg border border-border bg-card", className)}>
      <Button
        type="button"
        variant="ghost"
        className="w-full justify-between rounded-none px-3 py-2.5 md:hidden"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="inline-flex min-w-0 items-center gap-2">
          {slidersHorizontalIcon({ className: "size-[15px]" })}
          {label}
          {active > 0 && <span className="rounded-full bg-primary px-1.5 py-0.5 font-mono text-micro leading-micro text-primary-foreground">{active}</span>}
        </span>
        {chevronDownControlIcon({ className: cn("size-[15px] shrink-0 transition-transform", open && "rotate-180") })}
      </Button>
      <div id={bodyId} className={cn("flex flex-wrap items-end gap-3 px-3 pb-3 md:pt-3", !open && "max-md:hidden")}>
        {children}
      </div>
    </div>
  );
}
