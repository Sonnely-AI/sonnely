import { useState } from "react";
import { expect, userEvent, within } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import { Button } from "./Button.tsx";
import {
  DropdownMenuContent, DropdownMenuGroup, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem,
  DropdownMenuTrigger, type DropdownMenuProps,
} from "./DropdownMenu.tsx";

const models = { balanced: "Balanced model", fast: "Fast model" };

function ModelMenuExample() {
  const [model, setModel] = useState<keyof typeof models>("balanced");
  return (
    <>
      <DropdownMenuTrigger asChild><Button variant="outline">{models[model]}</Button></DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuRadioGroup value={model} onValueChange={(value) => {
          if (value === "balanced" || value === "fast") setModel(value);
        }}>
          <DropdownMenuGroup>
            <DropdownMenuLabel>Models</DropdownMenuLabel>
            <DropdownMenuRadioItem value="balanced">{models.balanced}</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="fast">{models.fast}</DropdownMenuRadioItem>
          </DropdownMenuGroup>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </>
  );
}

export const meta: ComponentMeta<DropdownMenuProps> = {
  args: { children: <ModelMenuExample /> },
  play: {
    Default: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      const { waitFor } = await import("storybook/test");
      const canvas = within(canvasElement);
      const portal = within(document.body);
      const trigger = canvas.getByRole("button", { name: models.balanced });
      trigger.focus();
      await userEvent.keyboard("{Enter}");
      const menu = within(await portal.findByRole("menu"));
      await expect(menu.getByRole("menuitemradio", { name: models.balanced })).toHaveAttribute("aria-checked", "true");
      await userEvent.keyboard("{End}");
      await expect(menu.getByRole("menuitemradio", { name: models.fast })).toHaveFocus();
      await userEvent.keyboard("{Enter}");
      const selected = canvas.getByRole("button", { name: models.fast });
      await waitFor(() => expect([portal.queryByRole("menu"), document.activeElement]).toEqual([null, selected]));
      await userEvent.keyboard("{Enter}");
      const reopened = within(await portal.findByRole("menu"));
      await expect(reopened.getByRole("menuitemradio", { name: models.fast })).toHaveAttribute("aria-checked", "true");
      await userEvent.keyboard("{Escape}");
      await waitFor(() => expect([portal.queryByRole("menu"), document.activeElement]).toEqual([null, selected]));
    },
  },
};
