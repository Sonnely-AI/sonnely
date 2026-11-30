import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { AdminTabs } from "./shell.tsx";

export const meta: ComponentMeta<ComponentProps<typeof AdminTabs>> = {
  args: { area: "overview", badges: { openTickets: 2, overdueTasks: 1 } },
};
