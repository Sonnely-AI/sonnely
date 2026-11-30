import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { PlaygroundInference } from "./playground-inference.tsx";

export const meta: ComponentMeta<ComponentProps<typeof PlaygroundInference>> = {
  args: { endpoint: "embeddings", signedIn: false, controls: null },
};
