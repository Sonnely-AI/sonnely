import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { CustomerFilters } from "./customers.tsx";
import type { Segment } from "./shared.tsx";

export const segments = {
  data: [{ id: "funded", name: "Funded", definition: '{"funded":"yes"}' }],
} satisfies { data: Segment[] };
export const flagOptions = { data: ["funded", "suspended"] };

export const meta: ComponentMeta<ComponentProps<typeof CustomerFilters>> = {
  args: { flag: "", funded: "", sort: "recent", segmentId: "", segments, flagOptions, segmentError: "" },
};
