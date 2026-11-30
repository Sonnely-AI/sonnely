import { expect, userEvent, within } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import { dialogExampleChildren } from "../examples/DialogOpenExample.tsx";
import type { DialogProps } from "./Dialog.tsx";

export const meta: ComponentMeta<DialogProps> = {
  args: { children: dialogExampleChildren },
  states: { Empty: { children: null } },
  play: {
    Default: async () => {
      const { waitFor } = await import("storybook/test");
      const canvas = within(document.body);
      const trigger = canvas.getByRole("button", { name: "Delete" });
      trigger.focus();
      await userEvent.keyboard("{Enter}");
      await expect((await canvas.findByRole("dialog", { name: "Delete the order?" })).contains(document.activeElement)).toBe(true);
      await userEvent.keyboard("{Escape}");
      await waitFor(() => expect([canvas.queryByRole("dialog"), document.activeElement]).toEqual([null, trigger]));
      await userEvent.click(trigger);
      await userEvent.click(await canvas.findByRole("button", { name: "Close" }));
      await waitFor(() => expect([canvas.queryByRole("dialog"), document.activeElement]).toEqual([null, trigger]));
    },
  },
};
