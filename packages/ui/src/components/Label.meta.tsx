import { expect, fn, userEvent, within } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import { Checkbox } from "./Checkbox.tsx";
import type { LabelProps } from "./Label.tsx";

const checked = fn();

export const meta: ComponentMeta<LabelProps> = {
  args: { children: <><Checkbox onCheckedChange={checked} />Gift wrap</> },
  states: { Empty: { children: null } },
  play: {
    Default: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      checked.mockClear();
      const canvas = within(canvasElement);
      const checkbox = canvas.getByRole("checkbox", { name: "Gift wrap" });
      await userEvent.click(canvas.getByText("Gift wrap"));
      await expect(checkbox.getAttribute("aria-checked")).toBe("true");
      checkbox.focus();
      await userEvent.keyboard(" ");
      await expect(checkbox.getAttribute("aria-checked")).toBe("false");
      await expect(checked.mock.calls).toEqual([[true], [false]]);
    },
  },
};
