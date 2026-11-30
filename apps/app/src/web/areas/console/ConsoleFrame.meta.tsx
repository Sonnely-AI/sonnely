import type { ComponentProps, ReactNode } from "react";
import type { ComponentMeta } from "vibestack/stories";
import { ConsoleFrame } from "./frame.tsx";

type Props = ComponentProps<typeof ConsoleFrame>;

export function inConsole(section: Props["section"]) {
  return (story: () => ReactNode) => <ConsoleFrame section={section}>{story()}</ConsoleFrame>;
}

export const meta: ComponentMeta<Props> = {
  args: { section: "Chat", children: <h1>Playground</h1> },
};
