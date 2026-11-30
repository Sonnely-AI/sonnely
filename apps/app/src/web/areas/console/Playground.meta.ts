import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import { inConsole } from "./ConsoleFrame.meta.tsx";
import type { Playground } from "./playground.tsx";

export const meta: ComponentMeta<ComponentProps<typeof Playground>> = { decorator: inConsole("Chat") };
