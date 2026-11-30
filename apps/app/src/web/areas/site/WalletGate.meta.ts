import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { WalletGate } from "./contact-shared.tsx";
export const meta: ComponentMeta<ComponentProps<typeof WalletGate>> = {
  args: { sessionState: { kind: "ready", wallet: "11111111111111111111111111111111" }, cluster: "devnet" },
  examples: { "Connect a wallet": { sessionState: { kind: "disconnected" } } },
};
