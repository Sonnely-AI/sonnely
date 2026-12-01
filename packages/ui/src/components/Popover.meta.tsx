import type { ComponentMeta } from "vibestack/stories";
import { Button } from "./Button.tsx";
import { PopoverClose, PopoverContent, PopoverTrigger, type PopoverProps } from "./Popover.tsx";

export const meta: ComponentMeta<PopoverProps> = {
  args: {
    children: <>
      <PopoverTrigger asChild><Button variant="outline">Route details</Button></PopoverTrigger>
      <PopoverContent aria-label="Route details" className="grid gap-2">
        <p className="text-sm">Choose which route serves your request.</p>
        <PopoverClose asChild><Button variant="outline" size="sm">Done</Button></PopoverClose>
      </PopoverContent>
    </>,
  },
};
