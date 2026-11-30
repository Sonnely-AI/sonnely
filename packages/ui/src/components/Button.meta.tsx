import { expect, within } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import type { ButtonProps } from "./Button.tsx";

export const meta: ComponentMeta<ButtonProps> = {
  args: { children: <span>Button</span> },
  examples: {
    Empty: { size: "icon", "aria-label": "Add", children: null },
  },
  play: {
    Loading: ({ canvasElement }: { canvasElement: HTMLElement }) => expect(within(canvasElement).getByRole("button").getAttribute("aria-busy")).toBe("true"),
  },
};
