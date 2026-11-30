import { expect, userEvent, within } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import type { SelectProps } from "./Select.tsx";

export const meta: ComponentMeta<SelectProps> = {
  args: {
    "aria-label": "Gateway route",
    defaultValue: "auto",
    children: <><option value="auto">Automatic</option><option value="private">Private inference</option></>,
  },
  play: {
    Default: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      const field = within(canvasElement).getByRole("combobox", { name: "Gateway route" });
      await userEvent.selectOptions(field, "private");
      await expect(field).toHaveValue("private");
    },
  },
};
