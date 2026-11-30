import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { ExportCustomers } from "./customers.tsx";
import { customers } from "./CustomersTable.meta.ts";

export const meta: ComponentMeta<ComponentProps<typeof ExportCustomers>> = {
  args: { rows: customers },
  examples: { "No customers to export": { rows: [] } },
};
