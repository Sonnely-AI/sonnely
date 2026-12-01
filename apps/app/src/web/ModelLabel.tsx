// spec/app/nav.md, "Story: Create from one composer"; spec/app/console/chat.md, "Choosing a model picks what the next message runs on"
import type { ModelChoice } from "./model-selection.ts";

export function ModelLabel({ model }: { model: Pick<ModelChoice, "name" | "mark" | "detail"> }) {
  return (
    <>
      {model.mark && <span className="grid size-6 shrink-0 place-items-center rounded-control bg-accent font-mono text-xs font-660 text-ring" aria-hidden="true">{model.mark}</span>}
      <span className="grid min-w-0 flex-1">
        <strong className="truncate text-sm leading-4 font-medium">{model.name}</strong>
        {model.detail && <small className="truncate text-xs leading-3.5 text-muted-foreground">{model.detail}</small>}
      </span>
    </>
  );
}
