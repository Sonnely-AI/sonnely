import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { Identity } from "./shared.tsx";
export const meta: ComponentMeta<ComponentProps<typeof Identity>> = {
  args: { customer: { name: "Atlas Research", username: "atlas", wallet: "11111111111111111111111111111111" } },
};
