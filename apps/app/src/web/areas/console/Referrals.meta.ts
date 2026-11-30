import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import { inConsole } from "./ConsoleFrame.meta.tsx";
import type { Referrals } from "./referrals.tsx";

export const meta: ComponentMeta<ComponentProps<typeof Referrals>> = { decorator: inConsole("Referrals") };
