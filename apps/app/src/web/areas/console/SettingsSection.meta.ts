import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import { inConsole } from "./ConsoleFrame.meta.tsx";
import type { SettingsSection } from "./settings.tsx";

export const meta: ComponentMeta<ComponentProps<typeof SettingsSection>> = { decorator: inConsole("Settings") };
