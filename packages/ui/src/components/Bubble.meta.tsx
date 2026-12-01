import type { ComponentMeta } from "vibestack/stories";
import { BubbleContent, type BubbleProps } from "./Bubble.tsx";

export const meta: ComponentMeta<BubbleProps> = {
  args: { children: <BubbleContent>Show me the request totals for this workspace.</BubbleContent> },
};
