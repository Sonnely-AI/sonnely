// spec/app/nav.md, "Story: Create from one composer"; spec/app/console/chat.md, "Choosing a model picks what the next message runs on"
import { ChevronDown } from "lucide-react";
import {
  Button, DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuLabel, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuTrigger, cn,
} from "@repo/ui";
import { ModelLabel } from "./ModelLabel.tsx";
import { modelTargetHeight, type ModelSelection } from "./model-selection.ts";

export function ModelSelector({ label, choices, selected, disabled, emptyLabel, pick }: ModelSelection & {
  label: string;
  disabled: boolean;
  emptyLabel: string;
}) {
  const name = choices.find((item) => item.id === selected)?.name ?? emptyLabel;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="auto" className={cn(modelTargetHeight, "min-w-0 max-w-full justify-between gap-1.5 px-2 py-1 text-[13px] md:pointer-fine:[[data-chat-part='composer']_&]:min-h-8")} disabled={disabled || choices.length === 0} aria-label={`${label}: ${name}`} title={name}>
          <span className="truncate">{name}</span>
          <ChevronDown size={13} className="shrink-0 text-muted-foreground [[data-chat-part='composer']_&]:hidden" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-w-[min(20rem,calc(100vw-1rem))]">
        <DropdownMenuRadioGroup value={selected ?? ""} onValueChange={pick}>
          <DropdownMenuGroup>
            <DropdownMenuLabel>{label}</DropdownMenuLabel>
            {choices.map((item) => (
              <DropdownMenuRadioItem key={item.id} value={item.id} textValue={item.name}>
                <ModelLabel model={item} />
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuGroup>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
