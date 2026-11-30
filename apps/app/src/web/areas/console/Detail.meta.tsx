import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { Detail } from "./bits.tsx";

export const meta: ComponentMeta<ComponentProps<typeof Detail>> = {
  args: { label: "Request", children: "req_01J3MR82TD42" },
  decorator: (story) => <dl>{story()}</dl>,
};
