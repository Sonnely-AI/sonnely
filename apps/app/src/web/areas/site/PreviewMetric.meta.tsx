import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { PreviewMetric } from "./preview.tsx";

export const meta: ComponentMeta<ComponentProps<typeof PreviewMetric>> = {
  args: { value: "$0.0014", label: "Estimated charge" },
};
