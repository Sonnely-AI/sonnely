import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { CatalogCards } from "./CatalogCards.tsx";
import { canonicalGroups } from "./catalog-data.ts";

export const meta: ComponentMeta<ComponentProps<typeof CatalogCards>> = {
  args: { groups: canonicalGroups, filterSignature: "" },
  examples: { "No matching models": { groups: [] } },
};
