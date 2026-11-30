import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import { bodyLines, parseBlocks } from "../../../docs.ts";
import type { Blocks } from "./blocks.tsx";

export const meta: ComponentMeta<ComponentProps<typeof Blocks>> = {
  args: { blocks: parseBlocks(bodyLines("quickstart")) },
  examples: { "API reference": { blocks: [{ kind: "apiref" }] } },
};
