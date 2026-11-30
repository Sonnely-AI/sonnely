import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { CustomerFilters } from "./customers.tsx";
import type { Segment } from "./shared.tsx";

const segments = {
  data: [{ id: "funded", name: "Funded", definition: '{"funded":"funded"}' }],
} satisfies { data: Segment[] };
const flagOptions = { data: ["funded", "suspended"] };

export const meta: ComponentMeta<ComponentProps<typeof CustomerFilters>> = {
  args: { flag: "", funded: "any", sort: "recent", segmentId: "", segments, flagOptions, segmentError: "" },
};
