import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { JournalMeta } from "./journal-index.tsx";
import { articles } from "./journal.ts";

export const meta: ComponentMeta<ComponentProps<typeof JournalMeta>> = {
  args: { article: articles[0] },
};
