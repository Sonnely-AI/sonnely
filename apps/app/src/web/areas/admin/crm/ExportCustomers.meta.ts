import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { ExportCustomers } from "./customers.tsx";
export const meta: ComponentMeta<ComponentProps<typeof ExportCustomers>> = {
  args: { rows: [{
    wallet: "11111111111111111111111111111111",
    username: "atlas",
    flags: ["funded"],
    balance: 24_500_000,
    joined: 1795478400000,
    funded: true,
    active: true,
  }] },
  examples: { "No customers to export": { rows: [] } },
};
