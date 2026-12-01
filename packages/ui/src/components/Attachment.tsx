import type { ComponentProps } from "react";
import { cn } from "../lib/cn.ts";
import { Button } from "./Button.tsx";

export type AttachmentProps = Omit<ComponentProps<"div">, "children"> & {
  /** File name shown in the attachment and used to name its remove action. */
  filename: string;
  /** Removes this file from its owning list when supplied. */
  onRemove?: () => void;
};

/**
 * Shows a file in a composer or message and optionally lets the owner remove it.
 * @design packages/design-system/design.md#layout-and-effects
 */
export function Attachment({ filename, onRemove, className, ...props }: AttachmentProps) {
  return (
    <div data-slot="attachment" className={cn("inline-flex min-h-8 max-w-full min-w-0 items-center gap-1.5 rounded-control border border-border bg-secondary px-2.5 text-sm text-secondary-foreground", className)} {...props}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-4 shrink-0 text-muted-foreground">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
        <path d="M14 2v6h6" />
      </svg>
      <span data-slot="attachment-title" className="min-w-0 truncate" title={filename}>{filename}</span>
      {onRemove && (
        <Button
          data-slot="attachment-action"
          type="button"
          variant="ghost"
          size="auto"
          className="-me-1.5 size-8 shrink-0 rounded-control text-muted-foreground [@media(width<=720px),_(pointer:coarse)]:size-11"
          aria-label={`Remove ${filename}`}
          onClick={onRemove}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="size-3.5">
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        </Button>
      )}
    </div>
  );
}
