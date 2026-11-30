import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { AdminOverview } from "./overview.tsx";

export const meta: ComponentMeta<ComponentProps<typeof AdminOverview>> = {
  args: { wallet: "11111111111111111111111111111111", badges: { openTickets: 2, overdueTasks: 1 } },
};
