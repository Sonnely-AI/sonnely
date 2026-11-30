import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import { inConsole } from "./ConsoleFrame.meta.tsx";
import type { ChatSection } from "./chat.tsx";

export const meta: ComponentMeta<ComponentProps<typeof ChatSection>> = { decorator: inConsole("Chat") };
