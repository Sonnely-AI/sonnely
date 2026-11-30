import { expect, userEvent, within } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";

export const meta: ComponentMeta = {
  play: {
    Default: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      const canvas = within(canvasElement);
      await userEvent.click(canvas.getByText("Quantity"));
      await userEvent.keyboard("12");
      await expect(canvas.getByRole<HTMLInputElement>("textbox", { name: "Quantity" }).value).toBe("12");
    },
  },
};
