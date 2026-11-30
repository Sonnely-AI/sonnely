import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { SyntaxTokens } from "./syntax.tsx";

export const meta: ComponentMeta<ComponentProps<typeof SyntaxTokens>> = {
  args: { line: [{ content: "Authorization: Bearer $SONNELY_KEY", offset: 0 }] },
};
