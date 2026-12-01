import { cn } from "../lib/cn.ts";
import { Button, type ButtonProps } from "./Button.tsx";

export type SuggestionProps = Omit<ButtonProps, "asChild" | "onClick"> & {
  /** Prompt text offered to the caller on selection. */
  suggestion: string;
  /** Receives the suggested prompt. */
  onClick?: (suggestion: string) => void;
};

/**
 * Offers a preset prompt that the caller can add to a draft.
 * @design packages/design-system/design.md#layout-and-effects
 */
export function Suggestion({ suggestion, onClick, children, className, variant = "outline", size = "sm", ...props }: SuggestionProps) {
  return (
    <Button
      data-slot="suggestion"
      variant={variant}
      size={size}
      className={cn("rounded-pill", size === "sm" && "px-2.5", className)}
      onClick={() => onClick?.(suggestion)}
      {...props}
    >
      {children ?? suggestion}
    </Button>
  );
}
