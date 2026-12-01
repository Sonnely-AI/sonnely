import type { ComponentProps } from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn, focusRing } from "../lib/cn.ts";

const bubbleVariants = cva("group/bubble relative flex w-fit max-w-[85%] min-w-0 flex-col gap-1 group-data-[align=end]/message:self-end data-[align=end]:self-end", {
  variants: {
    variant: {
      default: "*:data-[slot=bubble-content]:bg-primary *:data-[slot=bubble-content]:text-primary-foreground",
      secondary: "*:data-[slot=bubble-content]:bg-secondary *:data-[slot=bubble-content]:text-secondary-foreground",
      muted: "*:data-[slot=bubble-content]:bg-muted",
      tinted: "*:data-[slot=bubble-content]:bg-primary/10 *:data-[slot=bubble-content]:text-foreground",
      outline: "*:data-[slot=bubble-content]:border-border *:data-[slot=bubble-content]:bg-background",
      ghost: "max-w-full *:data-[slot=bubble-content]:rounded-none *:data-[slot=bubble-content]:border-0 *:data-[slot=bubble-content]:bg-transparent *:data-[slot=bubble-content]:p-0",
      destructive: "*:data-[slot=bubble-content]:border-destructive/45 *:data-[slot=bubble-content]:bg-destructive/10 *:data-[slot=bubble-content]:text-foreground",
    },
  },
  defaultVariants: { variant: "default" },
});

export type BubbleProps = ComponentProps<"div"> & VariantProps<typeof bubbleVariants> & {
  /** The side of the transcript the bubble aligns to. */
  align?: "start" | "end";
};

export type BubbleContentProps = ComponentProps<"div"> & {
  /** Applies presentation to a child element such as a link. */
  asChild?: boolean;
};

/**
 * The surface around a conversation prompt or short reply.
 * @design packages/design-system/design.md#layout-and-effects
 */
export function Bubble({ align = "start", className, variant = "default", ...props }: BubbleProps) {
  return <div data-slot="bubble" data-align={align} data-variant={variant} className={cn(bubbleVariants({ variant }), className)} {...props} />;
}

/** The visible content of a `Bubble`. */
export function BubbleContent({ asChild = false, className, ...props }: BubbleContentProps) {
  const Comp = asChild ? Slot : "div";
  return <Comp data-slot="bubble-content" className={cn("w-fit max-w-full min-w-0 rounded-lg border border-transparent px-2 py-1.5 text-sm leading-normal wrap-anywhere", asChild && focusRing, className)} {...props} />;
}
