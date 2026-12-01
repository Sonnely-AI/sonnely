// spec/app/nav.md, "Story: Create from one composer"; spec/app/console/chat.md, "Choosing a model picks what the next message runs on"
import { Check, ChevronDown } from "lucide-react";
import { useState } from "react";
import {
  Button, DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuLabel, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuTrigger, cn,
} from "@repo/ui";
import { SearchField } from "./search.tsx";

type ModelChoice = {
  id: string;
  name: string;
  mark?: string;
  detail?: string;
};

type ModelSelection = {
  choices: readonly ModelChoice[];
  selected: string | undefined;
  pick: (id: string) => void;
};

export function ModelSelector({ label, choices, selected, disabled, emptyLabel, pick }: ModelSelection & {
  label: string;
  disabled: boolean;
  emptyLabel: string;
}) {
  const name = choices.find((item) => item.id === selected)?.name ?? emptyLabel;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="touch" className="min-w-0 max-w-full justify-between px-2.5" disabled={disabled || choices.length === 0} aria-label={`${label}: ${name}`}>
          <span className="truncate">{name}</span>
          <ChevronDown size={14} className="shrink-0 text-muted-foreground" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-w-[min(20rem,calc(100vw-1rem))]">
        <DropdownMenuRadioGroup value={selected ?? ""} onValueChange={pick}>
          <DropdownMenuGroup>
            <DropdownMenuLabel>{label}</DropdownMenuLabel>
            {choices.map((item) => (
              <DropdownMenuRadioItem key={item.id} value={item.id} textValue={item.name} className="min-h-11">
                <ModelLabel model={item} />
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuGroup>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function ModelLabel({ model }: { model: Pick<ModelChoice, "name" | "mark" | "detail"> }) {
  return (
    <>
      {model.mark && <span className="grid size-8 shrink-0 place-items-center rounded-control bg-accent font-mono text-xs font-660 text-ring" aria-hidden="true">{model.mark}</span>}
      <span className="grid min-w-0 flex-1 gap-0.5">
        <strong className="truncate text-sm font-medium">{model.name}</strong>
        {model.detail && <small className="truncate text-xs text-muted-foreground">{model.detail}</small>}
      </span>
    </>
  );
}

export const modelChoiceClass = (selected: boolean) => cn(
  "h-auto w-full justify-start gap-3 rounded-lg border px-3 py-2 text-left whitespace-normal",
  selected ? "border-border bg-accent hover:bg-accent" : "border-transparent hover:bg-accent/70",
);

export function ModelChoices({ choices, selected, pick, className }: ModelSelection & { className?: string }) {
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const matches = choices.filter((item) => `${item.name} ${item.id} ${item.detail ?? ""}`.toLowerCase().includes(query));
  return (
    <>
      <SearchField value={search} onChange={(event) => setSearch(event.currentTarget.value)} placeholder="Find a model" aria-label="Find a model" />
      <div data-playground-model-results className={cn("grid gap-1 overflow-y-auto", className)}>
        {matches.map((item) => (
          <Button key={item.id} variant="ghost" aria-pressed={selected === item.id} onClick={() => pick(item.id)} className={modelChoiceClass(selected === item.id)}>
            <ModelLabel model={item} />
            {selected === item.id && <Check size={17} className="text-primary" aria-hidden="true" />}
          </Button>
        ))}
        {!matches.length && <p className="px-2 py-3 text-sm text-muted-foreground" role="status">No models match your search.</p>}
      </div>
    </>
  );
}
