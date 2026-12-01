import type { ComponentProps } from "react";
import { MessageScroller as MessageScrollerPrimitive } from "@shadcn/react/message-scroller";
import { cn, focusRing } from "../lib/cn.ts";
import { Button, type ButtonProps } from "./Button.tsx";

export type MessageScrollerProps = ComponentProps<typeof MessageScrollerPrimitive.Root> & {
  /** Configures the transcript's initial position, follow behavior, and scroll margins. */
  scrollOptions?: Omit<ComponentProps<typeof MessageScrollerPrimitive.Provider>, "children">;
};
export type MessageScrollerViewportProps = ComponentProps<typeof MessageScrollerPrimitive.Viewport>;
export type MessageScrollerContentProps = ComponentProps<typeof MessageScrollerPrimitive.Content>;
export type MessageScrollerItemProps = ComponentProps<typeof MessageScrollerPrimitive.Item>;
export type MessageScrollerButtonProps = ComponentProps<typeof MessageScrollerPrimitive.Button> & Pick<ButtonProps, "size" | "variant">;

/**
 * A transcript frame for `MessageScrollerViewport` and `MessageScrollerButton`.
 * @design packages/design-system/design.md#layout-and-effects
 */
export function MessageScroller({ className, scrollOptions, ...props }: MessageScrollerProps) {
  return (
    <MessageScrollerPrimitive.Provider {...scrollOptions}>
      <MessageScrollerPrimitive.Root data-slot="message-scroller" className={cn("relative flex size-full min-h-0 min-w-0 flex-col overflow-hidden", className)} {...props} />
    </MessageScrollerPrimitive.Provider>
  );
}

/** Keeps scrolling inside the transcript and lets keyboard readers focus it directly. */
export function MessageScrollerViewport({ className, ...props }: MessageScrollerViewportProps) {
  return (
    <MessageScrollerPrimitive.Viewport data-slot="message-scroller-viewport" tabIndex={0} className={cn(
      focusRing,
      "size-full min-h-0 min-w-0 overflow-y-auto overscroll-contain [overflow-anchor:none] focus-visible:-outline-offset-2 data-pending-scroll:invisible",
      className,
    )} {...props} />
  );
}

/** Contains the transcript rows and their live-region settings. */
export function MessageScrollerContent({ className, ...props }: MessageScrollerContentProps) {
  return <MessageScrollerPrimitive.Content data-slot="message-scroller-content" className={cn("flex min-w-0 flex-col gap-2.5", className)} {...props} />;
}

/** A transcript row. Give messages stable ids and mark the prompts that begin turns with `scrollAnchor`. */
export function MessageScrollerItem({ className, ...props }: MessageScrollerItemProps) {
  return <MessageScrollerPrimitive.Item data-slot="message-scroller-item" className={cn("min-w-0 shrink-0", className)} {...props} />;
}

/** Jumps to the beginning or end of the transcript when that direction has more content. */
export function MessageScrollerButton({ children, className, direction = "end", render, size = "sm", variant = "outline", ...props }: MessageScrollerButtonProps) {
  return (
    <MessageScrollerPrimitive.Button data-slot="message-scroller-button" data-direction={direction} direction={direction} className={cn(
      "absolute inset-s-1/2 min-h-9 -translate-x-1/2 shadow-sm max-md:min-h-11 pointer-coarse:min-h-11 data-[direction=end]:bottom-2 data-[direction=start]:top-2 data-[active=false]:invisible",
      className,
    )} render={render ?? <Button size={size} variant={variant} />} {...props}>
      {children ?? (direction === "end" ? "Jump to latest" : "Jump to start")}
    </MessageScrollerPrimitive.Button>
  );
}
