import type { ComponentProps } from "react";
import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu";
import { cn } from "../lib/cn.ts";

export type DropdownMenuProps = ComponentProps<typeof DropdownMenuPrimitive.Root>;
export type DropdownMenuContentProps = ComponentProps<typeof DropdownMenuPrimitive.Content>;
export type DropdownMenuRadioItemProps = ComponentProps<typeof DropdownMenuPrimitive.RadioItem>;

/**
 * A keyboard-accessible menu with a trigger and a floating content panel.
 * @design packages/design-system/design.md#layout-and-effects
 */
export function DropdownMenu(props: DropdownMenuProps) {
  return <DropdownMenuPrimitive.Root {...props} />;
}

export const DropdownMenuTrigger = DropdownMenuPrimitive.Trigger;
export const DropdownMenuGroup = DropdownMenuPrimitive.Group;
export const DropdownMenuRadioGroup = DropdownMenuPrimitive.RadioGroup;

/** The menu panel. It opens beside its trigger and stays inside the viewport. */
export function DropdownMenuContent({ className, sideOffset = 4, ...props }: DropdownMenuContentProps) {
  return (
    <DropdownMenuPrimitive.Portal>
      <DropdownMenuPrimitive.Content
        sideOffset={sideOffset}
        collisionPadding={8}
        className={cn("z-35 max-h-(--radix-dropdown-menu-content-available-height) min-w-(--radix-dropdown-menu-trigger-width) overflow-y-auto overscroll-contain rounded-lg border border-border bg-popover p-0.5 text-popover-foreground shadow-lg", className)}
        {...props}
      />
    </DropdownMenuPrimitive.Portal>
  );
}

/** A visible heading for related menu items. */
export function DropdownMenuLabel({ className, ...props }: ComponentProps<typeof DropdownMenuPrimitive.Label>) {
  return <DropdownMenuPrimitive.Label className={cn("px-2 py-1 text-xs font-medium text-muted-foreground", className)} {...props} />;
}

/** A mutually exclusive choice inside a `DropdownMenuRadioGroup`. */
export function DropdownMenuRadioItem({ className, children, ...props }: DropdownMenuRadioItemProps) {
  return (
    <DropdownMenuPrimitive.RadioItem
      className={cn("flex min-h-9 cursor-default items-center gap-1.5 rounded-control px-2 py-0.5 text-sm outline-none max-md:min-h-11 pointer-coarse:min-h-11 data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-accent data-highlighted:text-accent-foreground", className)}
      {...props}
    >
      <span className="grid size-4 shrink-0 place-items-center" aria-hidden="true">
        <DropdownMenuPrimitive.ItemIndicator className="size-2 rounded-full bg-primary" />
      </span>
      {children}
    </DropdownMenuPrimitive.RadioItem>
  );
}
