import { expect, isMockFunction, userEvent, within } from "storybook/test";
import type { ComponentMeta } from "vibestack/stories";
import type { ButtonLinkExampleProps } from "./ButtonLinkExample.tsx";

type LinkStory = { args: ButtonLinkExampleProps; canvasElement: HTMLElement };

const refusesClick = async (link: HTMLElement, onClick: ButtonLinkExampleProps["onClick"]) => {
  if (isMockFunction(onClick)) onClick.mockClear();
  await userEvent.click(link, { pointerEventsCheck: 0 });
  link.focus();
  await userEvent.keyboard("{Enter} ");
  await expect(onClick).not.toHaveBeenCalled();
};

export const meta: ComponentMeta<ButtonLinkExampleProps> = {
  play: {
    Default: async ({ args, canvasElement }: LinkStory) => {
      if (isMockFunction(args.onClick)) args.onClick.mockClear();
      await userEvent.click(within(canvasElement).getByRole("link", { name: "Orders" }));
      await expect(args.onClick).toHaveBeenCalled();
    },
    Disabled: async ({ args, canvasElement }: LinkStory) => {
      const link = within(canvasElement).getByRole("link", { name: "Orders" });
      await expect([link.getAttribute("aria-disabled"), link.tabIndex]).toEqual(["true", -1]);
      await refusesClick(link, args.onClick);
    },
    Loading: async ({ args, canvasElement }: LinkStory) => {
      const link = within(canvasElement).getByRole("link", { name: "Orders" });
      await expect([link.getAttribute("aria-disabled"), link.getAttribute("aria-busy"), link.tabIndex]).toEqual(["true", "true", -1]);
      await refusesClick(link, args.onClick);
    },
  },
};
