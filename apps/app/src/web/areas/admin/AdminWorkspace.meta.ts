import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { AdminWorkspace } from "./shell.tsx";

export const meta: ComponentMeta<ComponentProps<typeof AdminWorkspace>> = {
  args: { area: "overview", wallet: "11111111111111111111111111111111", role: "admin" },
  examples: {
    "Support operator": { area: "support", role: "support" },
    "Finance operator": { area: "payouts", role: "finance" },
    "Workspace member": { role: "member" },
  },
};
