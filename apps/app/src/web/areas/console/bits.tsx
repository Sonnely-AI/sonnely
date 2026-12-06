import { useId, useState, useSyncExternalStore, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { ChevronDown, LayoutGrid, SlidersHorizontal } from "lucide-react";
import { Button, Checkbox, EmptyState, cn } from "@repo/ui";

export const mobileCardTable = cn(
  "max-[721px]:overflow-x-visible max-[721px]:border-0",
  "max-[721px]:[&_table]:block max-[721px]:[&_table]:w-full max-[721px]:[&_tbody]:block max-[721px]:[&_tbody]:w-full max-[721px]:[&_thead]:sr-only",
  "max-[721px]:[&_tbody_tr]:my-2 max-[721px]:[&_tbody_tr]:grid max-[721px]:[&_tbody_tr]:grid-cols-2 max-[721px]:[&_tbody_tr]:gap-x-3 max-[721px]:[&_tbody_tr]:gap-y-2 max-[721px]:[&_tbody_tr]:rounded-lg max-[721px]:[&_tbody_tr]:border max-[721px]:[&_tbody_tr]:border-border max-[721px]:[&_tbody_tr]:bg-card max-[721px]:[&_tbody_tr]:p-3",
  "max-[721px]:[&_tr_:is(th,td)]:min-w-0 max-[721px]:[&_tr_:is(th,td)]:border-0 max-[721px]:[&_tr_:is(th,td)]:p-0 max-[721px]:[&_tr_:is(th,td)]:whitespace-normal max-[721px]:[&_tr_:is(th,td)]:wrap-anywhere",
  "max-[721px]:[&_th[scope=row]]:col-span-full max-[721px]:[&_td[data-span]]:col-span-full max-[721px]:[&_td[data-label]]:grid max-[721px]:[&_td[data-label]]:content-start max-[721px]:[&_td[data-label]]:justify-items-start max-[721px]:[&_td[data-label]]:gap-1",
  "max-[721px]:[&_td[data-label]]:before:font-mono max-[721px]:[&_td[data-label]]:before:text-xs max-[721px]:[&_td[data-label]]:before:tracking-table-heading max-[721px]:[&_td[data-label]]:before:text-muted-foreground max-[721px]:[&_td[data-label]]:before:uppercase max-[721px]:[&_td[data-label]]:before:content-[attr(data-label)]",
);

export function KeyScopeFields() {
  return (
    <fieldset className="grid gap-2">
      <legend className="text-sm font-medium">Endpoint access</legend>
      <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
        <label className="flex items-center gap-2"><Checkbox name="scopes" value="inference" defaultChecked /> Inference</label>
        <label className="flex items-center gap-2"><Checkbox name="scopes" value="batch" /> Batch</label>
        <label className="flex items-center gap-2"><Checkbox name="scopes" value="usage" /> Usage reconciliation</label>
      </div>
    </fieldset>
  );
}

export const shorten = (wallet: string) => wallet.slice(0, 4) + "…" + wallet.slice(-4);

export function creditDecimal(micros: number, minimumDecimals = 0) {
  const units = BigInt(Math.trunc(Math.abs(micros)));
  const whole = units / 1_000_000n;
  const fraction = (units % 1_000_000n)
    .toString()
    .padStart(6, "0")
    .replace(/0+$/, "")
    .padEnd(minimumDecimals, "0");
  return (micros < 0 ? "-" : "") + whole + (fraction ? "." + fraction : "");
}

export const creditBalance = (micros: number) => "$" + creditDecimal(micros, 2);

export function parseCreditAmount(value: string) {
  const decimal = /^(\d{1,10})(?:\.(\d{1,6}))?$/.exec(value.trim().replace(/^\./, "0."));
  if (!decimal) return null;
  const total = BigInt(decimal[1]) * 1_000_000n + BigInt((decimal[2] ?? "").padEnd(6, "0"));
  return total > 0n && total <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(total) : null;
}

export function formatRate(micros: number) {
  return "$" + new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 5 }).format(micros / 1_000_000);
}

export const date = (time: number) =>
  new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(time);
export const dateTime = (time: number) =>
  new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(time) + " UTC";
export const shortDate = (time: number) =>
  new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" }).format(time);
export const day = (time: number) => new Date(time).toISOString().slice(0, 10);
export const amount = (value: number | undefined) => value?.toLocaleString("en");
export const milliseconds = (value: number | undefined) => (value === undefined ? undefined : amount(value) + " ms");

export function WorkspaceHeading({
  icon: Icon = LayoutGrid,
  title,
  description,
  children,
}: {
  icon?: LucideIcon;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3 border-b border-border pb-4">
      <div className="flex min-w-0 items-start gap-2.5">
        <span className="mt-1 text-muted-foreground">
          <Icon size={16} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-balance">{title}</h1>
          {description ? <p className="mt-1 max-w-prose text-sm text-muted-foreground">{description}</p> : null}
        </div>
      </div>
      {children ? <div className="flex flex-wrap items-center justify-end gap-2.5">{children}</div> : null}
    </header>
  );
}

export function Empty({ title, children, icon }: { title: string; children: ReactNode; icon: ReactNode }) {
  return (
    <EmptyState title={title} icon={icon} className="rounded-lg border border-border bg-card px-6 py-14">
      {children}
    </EmptyState>
  );
}

export function Detail({ label, children, mono = false }: { label: string; children: ReactNode; mono?: boolean }) {
  return (
    <dl className="m-0 grid min-w-0 gap-1">
      <dt className="font-mono text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className={cn("min-w-0 wrap-anywhere text-sm", mono && "font-mono")}>{children}</dd>
    </dl>
  );
}

const narrowViewport = "(width <= 720px)";

function subscribeNarrowViewport(callback: () => void) {
  const query = window.matchMedia(narrowViewport);
  query.addEventListener("change", callback);
  return () => query.removeEventListener("change", callback);
}

function narrowViewportMatches() {
  return window.matchMedia(narrowViewport).matches;
}

export function FilterPanel({
  label,
  active = 0,
  className = "",
  children,
}: {
  label: string;
  active?: number;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const narrow = useSyncExternalStore(subscribeNarrowViewport, narrowViewportMatches, () => false);
  const bodyId = useId();
  return (
    <div className={cn("min-w-0", narrow && "grid gap-3", className)}>
      {narrow ? <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-11 w-full justify-between px-3 py-2"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="inline-flex min-w-0 items-center gap-2">
          <SlidersHorizontal size={15} aria-hidden="true" />
          {label}
          {active > 0 && <span className="inline-grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 font-mono text-xs font-semibold text-primary-foreground">{active}</span>}
        </span>
        <ChevronDown size={15} aria-hidden="true" className={cn("shrink-0 transition-transform", open && "rotate-180")} />
      </Button> : null}
      <div id={bodyId} hidden={narrow && !open} className="min-w-0">
        {children}
      </div>
    </div>
  );
}
