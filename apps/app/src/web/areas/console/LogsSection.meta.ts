import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import { inConsole } from "./ConsoleFrame.meta.tsx";
import type { LogsSection } from "./logs.tsx";

export const meta: ComponentMeta<ComponentProps<typeof LogsSection>> = { decorator: inConsole("Logs") };
