import type { ComponentProps } from "react";
import { cn } from "../lib/cn.ts";

export type MessageProps = ComponentProps<"div"> & {
  /** The side of the conversation the message belongs to. */
  align?: "start" | "end";
};

/**
 * A conversation message with content, attribution, and actions.
 * @design packages/design-system/design.md#layout-and-effects
 */
export function Message({ align = "start", className, ...props }: MessageProps) {
  return <div data-slot="message" data-align={align} className={cn("group/message relative flex w-full min-w-0 gap-1.5 text-sm data-[align=end]:flex-row-reverse", className)} {...props} />;
}

/** Holds a message's header, body and footer. */
export function MessageContent({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="message-content" className={cn("flex w-full max-w-full min-w-0 flex-col gap-1 wrap-break-word group-data-[align=end]/message:items-end", className)} {...props} />;
}

/** Names the sender or model. */
export function MessageHeader({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="message-header" className={cn("flex max-w-full min-w-0 items-center text-xs font-medium text-muted-foreground", className)} {...props} />;
}

/** Groups the message status and actions on the message's side. */
export function MessageFooter({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="message-footer" className={cn("flex max-w-full min-w-0 flex-wrap items-center gap-1 text-xs text-muted-foreground group-data-[align=end]/message:justify-end", className)} {...props} />;
}
