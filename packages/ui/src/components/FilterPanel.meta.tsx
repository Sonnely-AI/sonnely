import { expect, userEvent, within } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import type { FilterPanelProps } from "./FilterPanel.tsx";
import { Input } from "./Input.tsx";

export const meta: ComponentMeta<FilterPanelProps> = {
  args: {
    label: "Filter requests",
    active: 2,
    children: <Input aria-label="Model" placeholder="Any model" />,
  },
  play: {
    Default: async ({ canvasElement }: { canvasElement: HTMLElement }) => {
      const canvas = within(canvasElement);
      const toggle = canvas.getByRole("button", { name: /Filter requests/ });
      await expect(toggle.textContent).toContain("2");
      const initial = toggle.getAttribute("aria-expanded");
      const body = document.getElementById(toggle.getAttribute("aria-controls") ?? "");
      if (initial === "false") await userEvent.click(toggle);
      await expect(toggle.getAttribute("aria-expanded")).toBe("true");
      await expect(body?.contains(canvas.getByRole("textbox", { name: "Model" }))).toBe(true);
      await userEvent.click(toggle);
      await expect(toggle.getAttribute("aria-expanded")).toBe("false");
      if (window.matchMedia("(width <= 720px)").matches) await expect(canvas.queryByRole("textbox", { name: "Model" })).toBeNull();
      else await expect(canvas.getByRole("textbox", { name: "Model" })).toBeTruthy();
    },
  },
};
