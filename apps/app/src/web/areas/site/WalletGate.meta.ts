import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { WalletGate } from "./contact-shared.tsx";
import { request } from "./ContactFields.meta.ts";

export const meta: ComponentMeta<ComponentProps<typeof WalletGate>> = {
  args: { request },
  examples: { "Connect a wallet": { request: { ...request, sessionState: { kind: "disconnected" } } } },
};
