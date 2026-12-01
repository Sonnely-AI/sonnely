// spec/app/nav.md, "Story: Create from one composer"; spec/app/console/chat.md, "Choosing a model picks what the next message runs on"
import { Check } from "lucide-react";
import { useState, type Ref } from "react";
import { Button, cn } from "@repo/ui";
import { ModelLabel } from "./ModelLabel.tsx";
import { modelTargetHeight, type ModelSelection } from "./model-selection.ts";
import { SearchField } from "./search.tsx";

export const modelChoiceClass = (selected: boolean) => cn(
  modelTargetHeight,
  "h-auto w-full justify-start gap-2 rounded-control border px-2 py-0.5 text-left whitespace-normal focus-visible:ring-inset",
  selected ? "border-border bg-accent hover:bg-accent" : "border-transparent hover:bg-accent/70",
);

export function ModelChoices({ choices, selected, pick, className, searchRef }: ModelSelection & {
  className?: string;
  searchRef?: Ref<HTMLInputElement>;
}) {
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const matches = choices.filter((item) => `${item.name} ${item.id} ${item.detail ?? ""}`.toLowerCase().includes(query));
  return (
    <>
      <SearchField ref={searchRef} inputClassName={cn(modelTargetHeight, "py-1")} value={search} onChange={(event) => setSearch(event.currentTarget.value)} placeholder="Find a model" aria-label="Find a model" />
      <div data-playground-model-results className={cn("grid gap-0.5 overflow-y-auto", className)}>
        {matches.map((item) => (
          <Button key={item.id} variant="ghost" aria-pressed={selected === item.id} onClick={() => pick(item.id)} className={modelChoiceClass(selected === item.id)}>
            <ModelLabel model={item} />
            {selected === item.id && <Check size={14} className="text-primary" aria-hidden="true" />}
          </Button>
        ))}
        {!matches.length && <p className="px-2 py-2 text-sm text-muted-foreground" role="status">No models match your search.</p>}
      </div>
    </>
  );
}
