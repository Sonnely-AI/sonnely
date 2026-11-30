import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { Identity } from "./shared.tsx";
import { customers } from "./CustomersTable.meta.ts";

export const meta: ComponentMeta<ComponentProps<typeof Identity>> = {
  args: { customer: customers[0] },
};
