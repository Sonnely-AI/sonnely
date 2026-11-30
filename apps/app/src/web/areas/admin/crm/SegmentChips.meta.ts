import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { SegmentChips } from "./customers.tsx";
import { segments } from "./CustomerFilters.meta.ts";

export const meta: ComponentMeta<ComponentProps<typeof SegmentChips>> = {
  args: { segments, segmentId: "funded" },
  examples: { "No selected view": { segmentId: "" } },
};
