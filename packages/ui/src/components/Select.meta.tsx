import { expect, userEvent, within } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import type { SelectProps } from "./Select.tsx";

export const meta: ComponentMeta<SelectProps> = {
  args: {
    "aria-label": "Gateway route",
    children: <><option value="auto">Automatic</option><option value="private">Private inference</option></>,
  },
  states: { Empty: { "aria-label": "Gateway route", children: null } },
  play: {
    Default: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      const field = within(canvasElement).getByRole("combobox", { name: "Gateway route" });
      await userEvent.selectOptions(field, "private");
      await expect(field).toHaveValue("private");
    },
    Multiple: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      const field = within(canvasElement).getByRole("listbox", { name: "Gateway route" });
      await userEvent.selectOptions(field, ["auto", "private"]);
      await expect(field).toHaveValue(["auto", "private"]);
    },
  },
};
