import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { balanceOf, type Ledger } from "../../../../gen/app__billing__ledger.ts";
import { CopyButton as UiCopyButton, EmptyState, cn } from "@repo/ui";
import { shortenWallet } from "../../shell/format.ts";

export const shorten = shortenWallet;

export function walletBalance(ledger: Ledger | undefined, wallet: string) {
  return ledger ? balanceOf(ledger, wallet) : 0;
}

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
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-x-5 gap-y-4">
      <div className="flex min-w-0 items-start gap-2">
        <span className="mt-1 text-muted-foreground">
          <Icon size={16} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h1 className="text-heading leading-heading font-strong tracking-heading">{title}</h1>
          <p className="mt-1 max-w-prose text-ui text-muted-foreground">{description}</p>
        </div>
      </div>
      {children ? <div className="flex flex-wrap items-center justify-end gap-2.5">{children}</div> : null}
    </header>
  );
}

export function CopyButton({ value, label = "Copy", quiet = true, className = "" }: { value: string; label?: string; quiet?: boolean; className?: string }) {
  return <UiCopyButton value={value} label={label} text={label} variant={quiet ? "ghost" : "outline"} size="sm" className={className} />;
}

export function Empty({ title, children, icon }: { title: string; children: ReactNode; icon: ReactNode }) {
  return <EmptyState title={title} icon={icon} className="rounded-lg border border-border bg-card px-6 py-14">{children}</EmptyState>;
}

export function Failure({ message }: { message: string }) {
  return message ? (
    <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-ui text-destructive" role="alert">
      {message}
    </p>
  ) : null;
}

export function Detail({ label, children, mono = false }: { label: string; children: ReactNode; mono?: boolean }) {
  return (
    <div className="grid min-w-0 gap-1">
      <dt className="font-mono text-micro font-medium uppercase tracking-micro text-muted-foreground">{label}</dt>
      <dd className={cn("min-w-0 wrap-anywhere text-ui", mono && "font-mono")}>{children}</dd>
    </div>
  );
}
