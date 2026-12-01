import type { ComponentMeta } from "vibestack/stories";
import type { HeaderBalanceProps } from "./HeaderBalance.tsx";

export const meta: ComponentMeta<HeaderBalanceProps> = {
  args: { balanceMicros: 12_500_000 },
  examples: {
    "Low balance": { balanceMicros: 35_000 },
    "Loading balance": { balanceMicros: undefined },
  },
};
