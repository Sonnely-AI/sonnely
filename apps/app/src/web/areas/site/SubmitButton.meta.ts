import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { SubmitButton } from "./contact-shared.tsx";
import { request } from "./ContactFields.meta.ts";

export const meta: ComponentMeta<ComponentProps<typeof SubmitButton>> = {
  args: { request },
  examples: {
    "Wallet required": { request: { ...request, sessionState: { kind: "disconnected" } } },
    Sending: { request: { ...request, submission: { kind: "sending" } } },
  },
};
