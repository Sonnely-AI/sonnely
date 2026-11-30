import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@repo/ui";

export function PlaygroundCopyButton({ value, label = "Copy", text = label }: { value: string; label?: string; text?: string }) {
  const [status, setStatus] = useState("");
  const reset = () => setStatus("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus("Copied");
    } catch {
      setStatus("Copy failed");
    }
  }

  return (
    <Button type="button" variant="outline" size="sm" onClick={() => void copy()} onBlur={reset} onPointerLeave={reset} aria-label={status || label}>
      {status === "Copied" ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
      <span>{status || text}</span>
    </Button>
  );
}
