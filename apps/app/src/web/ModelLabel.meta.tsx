import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { ModelLabel } from "./model-selector.tsx";

export const meta: ComponentMeta<ComponentProps<typeof ModelLabel>> = {
  args: { model: { name: "Sonora Small", mark: "S", detail: "Text generation" } },
};
