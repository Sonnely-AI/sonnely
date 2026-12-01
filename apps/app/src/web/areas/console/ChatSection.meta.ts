import { createElement, type ReactNode } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { ChatSectionProps } from "./ChatSection.tsx";

export const meta: ComponentMeta<ChatSectionProps> = {
  args: { composer: null },
  decorator: (story: () => ReactNode) => createElement("div", {
    className: "flex h-[max(23rem,calc(100dvh-3rem))] min-w-0 flex-col",
  }, story()),
};
