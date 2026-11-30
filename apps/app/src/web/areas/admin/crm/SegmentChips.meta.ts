import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { SegmentChips } from "./customers.tsx";
export const meta: ComponentMeta<ComponentProps<typeof SegmentChips>> = {
  args: { segments: { data: [{ id: "funded", name: "Funded", definition: '{"funded":"funded"}' }] }, segmentId: "funded" },
  examples: { "No selected view": { segmentId: "" } },
};
