import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { PreviewFacts } from "./preview.tsx";

export const meta: ComponentMeta<ComponentProps<typeof PreviewFacts>> = {
  args: {
    label: "Example request",
    rows: [
      ["Route", "Private inference"],
      ["Input tokens", "1,200"],
      ["Estimated charge", "$0.0014"],
    ],
  },
};
