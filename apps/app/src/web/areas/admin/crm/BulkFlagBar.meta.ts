import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { BulkFlagBar } from "./customers.tsx";
import { flagOptions } from "./CustomerFilters.meta.ts";
import { customers } from "./CustomersTable.meta.ts";

export const meta: ComponentMeta<ComponentProps<typeof BulkFlagBar>> = {
  args: { selected: customers.map(({ id }) => id), flagOptions, bulkFlag: "", bulkError: "" },
};
