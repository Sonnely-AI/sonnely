import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { DocsPage } from "./page.tsx";

export const meta: ComponentMeta<ComponentProps<typeof DocsPage>> = {
  args: { slug: "quickstart" },
  examples: { "Verify a receipt": { slug: "attestation" } },
};
