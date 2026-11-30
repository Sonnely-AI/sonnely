// spec/app/nav.md, "Story: Move around"
import { cn } from "@repo/ui";
import type { ReactNode } from "react";
import { siteContainer } from "./ui.ts";

const label = "font-mono text-[11px] font-560 tracking-letter-label text-primary uppercase";
const titleStyle = "font-serif text-[clamp(30px,3.8vw,48px)] leading-none font-normal tracking-letter-heading";
const paperShadow = "shadow-correspondence-paper [[data-site-shell][data-theme=dark]_&]:shadow-correspondence-paper-dark";
const paperEdge = "border border-border bg-card [[data-site-shell][data-theme=dark]_&]:border-primary/30";

export const correspondencePage = cn(
  siteContainer,
  "max-w-295 pt-[clamp(34px,5vw,70px)] pb-[clamp(76px,9vw,124px)] [@media(width<=620px)]:pt-7",
);
export const correspondenceLetter = cn(
  paperEdge,
  paperShadow,
  "[[data-site-shell][data-theme=light]_&]:shadow-correspondence-sheet-light",
);
export const correspondenceSheet = cn(
  correspondenceLetter,
  "mb-[clamp(34px,5vw,56px)] overflow-hidden rounded-lg [background-image:repeating-linear-gradient(0deg,transparent_0_6px,--alpha(var(--foreground)_/_1.3%)_6px_7px)]",
);
export const correspondenceSheetHeading = cn(
  "flex items-center justify-between gap-4.5 border-b border-border bg-secondary/46 bg-linear-to-r from-primary/7 to-transparent to-64% p-[clamp(18px,3vw,26px)]",
  "[@media(width<=620px)]:flex-col [@media(width<=620px)]:items-start",
);
export const correspondenceStamp = "grid size-14.5 rotate-[8deg] place-items-center rounded-full border border-dashed border-primary bg-primary/7 text-primary [@media(width<=620px)]:size-12";
export const correspondenceNotes = {
  root: "mb-[clamp(28px,4vw,44px)] grid grid-cols-[minmax(180px,0.32fr)_minmax(0,1fr)] gap-[clamp(20px,4vw,42px)] [@media(width<=900px)]:grid-cols-1",
  header: "grid content-start gap-1.75",
  cards: "grid grid-cols-3 gap-3 [@media(width<=900px)]:grid-cols-1",
  card: "grid content-start gap-2.25 rounded-md border border-border bg-card p-4.25 shadow-sm",
  title: "font-serif text-[22px] font-normal tracking-numeric-value",
  copy: "text-[13px] leading-[1.55] text-muted-foreground",
};
export const correspondenceAction = "inline-flex w-fit items-center gap-1.25 text-[13px] font-650 text-primary no-underline [&:hover]:underline [&:hover]:underline-offset-4";

export { label as correspondenceLabel, titleStyle as correspondenceHeading };

export interface SiteBrief {
  title: string;
  rows: readonly (readonly [label: string, value: string])[];
}

export function CorrespondenceHero({
  eyebrow,
  title,
  description,
  brief,
  actionsLabel = "Page actions",
  asideLabel = brief.title,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  brief: SiteBrief;
  actionsLabel?: string;
  asideLabel?: string;
  children: ReactNode;
}) {
  return (
    <header
      className={cn(
        "relative mb-[clamp(34px,5vw,58px)] grid grid-cols-[minmax(0,1.35fr)_minmax(260px,0.65fr)] items-end gap-[clamp(28px,5vw,70px)] [@media(width<=900px)]:grid-cols-1",
        "before:pointer-events-none before:absolute before:inset-x-0 before:-top-6.5 before:h-44.5 before:rounded-pill before:bg-radial before:from-primary/10 before:to-transparent before:to-70%",
      )}
      data-correspondence-hero=""
    >
      <div className="relative grid gap-3.25">
        <span className={label}>{eyebrow}</span>
        <h1 className="max-w-190 font-serif text-[clamp(52px,7vw,92px)] leading-[0.92] font-normal tracking-letter-title [@media(width<=620px)]:text-[clamp(45px,14vw,62px)]">{title}</h1>
        <p className="max-w-142.5 text-[clamp(15px,1.3vw,17px)] leading-[1.65] text-pretty text-muted-foreground">{description}</p>
        <nav className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2.5" aria-label={actionsLabel}>{children}</nav>
      </div>
      <aside className={cn(
        paperEdge,
        paperShadow,
        "relative rotate-[0.8deg] rounded-md bg-linear-135 from-transparent from-87% to-primary/12 to-87% p-4.5 [[data-site-shell][data-theme=light]_&]:shadow-correspondence-paper-light [@media(width<=900px)]:rotate-none",
      )} aria-label={asideLabel}>
        <span className="block border-b border-dashed border-input/60 pb-2.75 font-mono text-[10px] tracking-letter-label text-muted-foreground uppercase">{brief.title}</span>
        <dl className="grid">
          {brief.rows.map(([rowLabel, value]) => (
            <div className="flex justify-between gap-4 border-b border-dashed border-border/72 py-2.5 last:border-0 last:pb-0 [@media(width<=620px)]:grid [@media(width<=620px)]:gap-0.5" key={rowLabel}>
              <dt className="text-xs text-muted-foreground">{rowLabel}</dt>
              <dd className="text-right font-mono text-xs font-650 [@media(width<=620px)]:text-left">{value}</dd>
            </div>
          ))}
        </dl>
      </aside>
    </header>
  );
}
