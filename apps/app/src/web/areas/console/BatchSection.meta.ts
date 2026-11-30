import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import { inConsole } from "./ConsoleFrame.meta.tsx";
import type { BatchSection } from "./batch.tsx";

export const meta: ComponentMeta<ComponentProps<typeof BatchSection>> = { decorator: inConsole("Batch") };
