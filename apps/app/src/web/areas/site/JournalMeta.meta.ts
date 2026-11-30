import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { JournalMeta } from "./journal-index.tsx";

export const meta: ComponentMeta<ComponentProps<typeof JournalMeta>> = {
  args: { category: "Operations", minutes: 3 },
};
