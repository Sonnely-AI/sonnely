import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { ConsumerBalance } from "./ConsumerBalance.tsx";

type Props = ComponentProps<typeof ConsumerBalance>;

export const meta: ComponentMeta<Props> = {
  args: { state: { kind: "signed-in", balanceMicros: 12_500_000 } },
  examples: {
    "Low balance": { state: { kind: "signed-in", balanceMicros: 35_000 } },
    "Loading balance": { state: { kind: "loading" } },
    "Signed out": { state: { kind: "signed-out", signInHref: "/chat" } },
  },
};
