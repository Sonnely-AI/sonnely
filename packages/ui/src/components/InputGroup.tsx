import type { ComponentProps } from "react";
import { cn } from "../lib/cn.ts";
import { Button, type ButtonProps } from "./Button.tsx";
import { Textarea, type TextareaProps } from "./Textarea.tsx";

export type InputGroupProps = ComponentProps<"div">;

const addonAlignment = {
  "inline-start": "order-first ps-3",
  "inline-end": "order-last pe-3",
  "block-start": "order-first w-full flex-wrap px-3 pt-2",
  "block-end": "order-last w-full flex-wrap px-3 pb-2",
};

export type InputGroupAddonProps = ComponentProps<"div"> & {
  /** Position in the field relative to its main text control. */
  align?: keyof typeof addonAlignment;
};

export type InputGroupTextareaProps = TextareaProps;
export type InputGroupButtonProps = ButtonProps;

/**
 * A shared field surface for a multiline input and its supporting controls.
 * @design packages/design-system/design.md#layout-and-effects
 */
export function InputGroup({ className, ...props }: InputGroupProps) {
  return (
    <div
      data-slot="input-group"
      role="group"
      className={cn(
        "relative flex w-full min-w-0 items-center rounded-control border border-input bg-card text-foreground transition-colors",
        "has-[>[data-align=block-start]]:flex-col has-[>[data-align=block-end]]:flex-col",
        "has-[[data-slot=input-group-control]:focus-visible]:border-ring has-[[data-slot=input-group-control]:focus-visible]:ring-2 has-[[data-slot=input-group-control]:focus-visible]:ring-ring/30",
        "has-[[data-slot=input-group-control][aria-invalid=true]]:border-destructive has-[[data-slot=input-group-control][aria-invalid=true]:focus-visible]:ring-destructive",
        className,
      )}
      {...props}
    />
  );
}

/** Places controls or attachments alongside the text area or on their own row. */
export function InputGroupAddon({ align = "inline-start", className, ...props }: InputGroupAddonProps) {
  return (
    <div
      data-slot="input-group-addon"
      data-align={align}
      className={cn("flex min-w-0 shrink-0 items-center gap-2", addonAlignment[align], className)}
      {...props}
    />
  );
}

/** Uses the shared textarea behavior inside the input group's focus surface. */
export function InputGroupTextarea({ className, ...props }: InputGroupTextareaProps) {
  return (
    <Textarea
      data-slot="input-group-control"
      className={cn(
        "min-h-12 min-w-0 flex-1 resize-none rounded-none border-0 bg-transparent px-3 py-2 shadow-none focus-visible:ring-0 aria-invalid:focus-visible:ring-0 forced-colors:focus-visible:outline-offset-0",
        className,
      )}
      {...props}
    />
  );
}

/** Applies the shared button semantics to a compact input-group action. */
export function InputGroupButton({ variant = "ghost", size = "icon", ...props }: InputGroupButtonProps) {
  return <Button data-slot="input-group-button" variant={variant} size={size} {...props} />;
}
