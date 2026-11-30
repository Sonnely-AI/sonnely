import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import { initial } from "../../../../gen/app__console.ts";
import type { Onboarding } from "./onboarding.tsx";

export const meta: ComponentMeta<ComponentProps<typeof Onboarding>> = {
  args: { wallet: "", settings: initial, cluster: "devnet", canFund: false },
  examples: {
    "Review workspace terms": { wallet: "11111111111111111111111111111111", termsRequired: true },
    "Set up the workspace profile": { wallet: "11111111111111111111111111111111" },
  },
};
