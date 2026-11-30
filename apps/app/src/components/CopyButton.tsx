import { Button, cn, type ButtonProps } from "@repo/ui";
import { Effect, Exit } from "effect";
import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { copyText } from "../web/clipboard.vibe";

export type CopyButtonProps = Omit<ButtonProps, "asChild" | "children" | "onBlur" | "onClick" | "onPointerLeave" | "type" | "value"> & {
  value: string;
  label?: string;
  text?: string;
  persistent?: boolean;
};

const feedbackLabels = { idle: undefined, copied: "Copied", failed: "Copy failed" } as const;

export function CopyButton({ value, label = "Copy", text = label, persistent = false, variant = "outline", size = "sm", className, ...props }: CopyButtonProps) {
  const [feedback, setFeedback] = useState<keyof typeof feedbackLabels>("idle");
  const feedbackLabel = feedbackLabels[feedback];
  const reset = persistent ? undefined : () => setFeedback("idle");
  const Icon = feedback === "copied" ? Check : Copy;
  return (
    <Button
      {...props}
      type="button"
      variant={variant}
      size={size}
      className={cn("gap-1.5", className)}
      aria-label={feedbackLabel ?? label}
      onBlur={reset}
      onPointerLeave={reset}
      onClick={() => {
        void Effect.runPromiseExit(copyText(value)).then((result) => setFeedback(Exit.isSuccess(result) ? "copied" : "failed"));
      }}
    >
      <Icon size={15} aria-hidden="true" />
      <span>{feedbackLabel ?? text}</span>
    </Button>
  );
}
