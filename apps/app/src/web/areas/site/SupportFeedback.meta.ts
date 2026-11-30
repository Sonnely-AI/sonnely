import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { SupportFeedback } from "./contact-shared.tsx";
export const meta: ComponentMeta<ComponentProps<typeof SupportFeedback>> = {
  args: { emailFallback: "mailto:sonnely@symbaiex.com?subject=Workspace%20support", submission: { kind: "sent", reference: "request-41" } },
  examples: {
    "Retry submission": { submission: { kind: "failed", message: "The request could not be sent. Your draft is still here." } },
  },
};
