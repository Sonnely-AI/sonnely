import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { ConsoleFrame } from "./frame.tsx";

type Props = ComponentProps<typeof ConsoleFrame>;

export const meta: ComponentMeta<Props> = {
  args: { section: "Chat", children: <h1>Playground</h1> },
};
