import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { BulkFlagBar } from "./customers.tsx";
export const meta: ComponentMeta<ComponentProps<typeof BulkFlagBar>> = {
  args: { selectedCount: 1, flagOptions: { data: ["funded", "suspended"] }, bulkFlag: "funded", bulkError: "" },
  examples: { Empty: { selectedCount: 0 } },
};
