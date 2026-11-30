import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { Markdown } from "./Markdown.tsx";

export const meta: ComponentMeta<ComponentProps<typeof Markdown>> = {
  args: { lines: ["Authenticate API requests with a bearer key.", "", "See [API keys](/console/keys)."] },
};
