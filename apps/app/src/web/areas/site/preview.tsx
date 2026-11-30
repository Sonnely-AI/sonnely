// spec/app/site/index.md, "Story: Check the service status"
import { cn } from "@repo/ui";
import { ReceiptText } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

const sitePreview = "grid m-0 w-full overflow-hidden rounded-sm border border-border bg-workspace-preview-hover shadow-workspace-preview-depth";

export const previewBody = "grid content-start gap-[clamp(13px,1.8vw,18px)] [padding:clamp(14px,2vw,22px)_clamp(13px,1.8vw,20px)]";
export const splitPreviewBody = cn(previewBody, "[@media(width>=860px)]:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] [@media(width>=860px)]:items-start");

type PreviewFigureProps = Pick<ComponentProps<"figure">, "aria-label" | "className" | "children"> & {
  icon?: ReactNode;
  title: string;
  note?: string;
};

export function PreviewFigure({ icon = <ReceiptText size={14} aria-hidden="true" />, title, note, className, children, ...figure }: PreviewFigureProps) {
  return (
    <figure className={cn(sitePreview, className)} data-site-preview="" {...figure}>
      <figcaption className="flex flex-wrap items-center gap-1.75 border-b border-border bg-gradient-workspace-preview-edge px-[clamp(13px,1.8vw,20px)] py-2.5 font-mono text-[11.5px] font-medium leading-[normal] tracking-caption lowercase">
        {icon} <strong>{title}</strong>
        {note && <small className="ms-auto text-muted-foreground">{note}</small>}
      </figcaption>
      {children}
    </figure>
  );
}

export function PreviewMetric({
  value,
  label,
  variant = "invoice",
  children,
}: {
  value: ReactNode;
  label: string;
  variant?: "invoice" | "workspace";
  children?: ReactNode;
}) {
  return (
    <div className={cn(
      "grid min-w-0 gap-1",
      variant === "workspace" ? "[align-content:start] [@media(width>=860px)]:py-1.5" : "content-start",
    )} data-preview-part="hero">
      <strong className={cn(
        "font-mono text-[clamp(26px,2.9vw,38px)] font-550 leading-[1.05] tracking-numeric-value text-foreground",
        variant === "invoice" && "tabular-nums",
      )}>{value}</strong>
      <span className={cn(
        "tracking-caption text-muted-foreground lowercase",
        variant === "workspace" ? "[font:var(--font-weight-medium)_11.5px_var(--font-mono)]" : "font-mono text-[11.5px] font-medium",
      )}>{label}</span>
      {children}
    </div>
  );
}

type PreviewFact = readonly [label: string, value: ReactNode];

export function PreviewFacts({
  rows,
  label,
  className,
}: {
  rows: readonly PreviewFact[];
  label?: string;
  className?: string;
}) {
  return (
    <dl className={cn("m-0 grid content-start font-mono text-xs font-medium tracking-meta", className)} aria-label={label}>
      {rows.map(([term, value]) => (
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-[7.5px] not-first:border-t not-first:border-border/66" key={term}>
          <dt className="text-muted-foreground">{term}</dt>
          <dd className="m-0 inline-flex items-center gap-1 text-end font-560 text-foreground tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
