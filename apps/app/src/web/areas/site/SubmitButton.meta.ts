import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { SubmitButton } from "./contact-shared.tsx";
export const meta: ComponentMeta<ComponentProps<typeof SubmitButton>> = {
  args: { state: "ready" },
  examples: {
    "Wallet required": { state: "wallet-required" },
    Sending: { state: "sending" },
  },
};
