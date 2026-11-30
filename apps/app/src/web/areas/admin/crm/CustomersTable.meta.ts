import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { CustomersTable } from "./customers.tsx";
import type { Customer } from "./shared.tsx";

const wallet = "11111111111111111111111111111111";

export const customers: Customer[] = [{
  id: wallet,
  wallet,
  name: "Atlas Research",
  username: "atlas",
  joined: 1795478400000,
  balance: 24_500_000,
  role: "owner",
  funded: true,
  active: true,
  flags: ["funded"],
  usage: 12,
  status: "Active",
}];

export const meta: ComponentMeta<ComponentProps<typeof CustomersTable>> = {
  args: { rows: customers, selected: [] },
  examples: {
    "Selected for review": { selected: [wallet] },
    "No matching customers": { rows: [] },
  },
};
