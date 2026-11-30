import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import { models } from "./playground-data.ts";
import type { PlaygroundRoute } from "./playground-route.tsx";

export const meta: ComponentMeta<ComponentProps<typeof PlaygroundRoute>> = {
  args: {
    model: models[0]?.id ?? "",
    provider: "near-ai",
    fallbacks: [],
    availableProviders: ["near-ai", "phala", "tinfoil"],
  },
  examples: { "With fallback": { fallbacks: ["phala", "tinfoil"] } },
};
