import { expect, userEvent, within } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import type { SearchFieldProps } from "./SearchField.tsx";

export const meta: ComponentMeta<SearchFieldProps> = {
  args: { "aria-label": "Find a model", placeholder: "Model or provider" },
  play: {
    Default: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      const field = within(canvasElement).getByRole<HTMLInputElement>("searchbox", { name: "Find a model" });
      await userEvent.click(field);
      await userEvent.keyboard("example");
      await expect(field.value).toBe("example");
    },
  },
};
