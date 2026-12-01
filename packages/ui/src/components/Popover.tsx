import type { ComponentProps } from "react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { cn } from "../lib/cn.ts";

export type PopoverProps = ComponentProps<typeof PopoverPrimitive.Root>;
export type PopoverContentProps = ComponentProps<typeof PopoverPrimitive.Content>;

/**
 * A floating panel anchored to its trigger with managed focus and dismissal.
 * @design packages/design-system/design.md#layout-and-effects
 */
export function Popover(props: PopoverProps) {
  return <PopoverPrimitive.Root {...props} />;
}

export const PopoverTrigger = PopoverPrimitive.Trigger;
export const PopoverClose = PopoverPrimitive.Close;

/** Renders the panel in a portal and gives its contents an accessible name with aria-label or aria-labelledby. */
export function PopoverContent({ className, sideOffset = 6, collisionPadding = 8, ...props }: PopoverContentProps) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        data-slot="popover-content"
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        className={cn("z-35 w-72 rounded-lg border border-border bg-popover p-3 text-popover-foreground shadow-lg", className)}
        {...props}
      />
    </PopoverPrimitive.Portal>
  );
}
