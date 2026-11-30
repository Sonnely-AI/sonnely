import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { PreviewFigure } from "./preview.tsx";

export const meta: ComponentMeta<ComponentProps<typeof PreviewFigure>> = {
  args: { title: "Example receipt", note: "USD", children: "Estimated charge $0.012" },
};
