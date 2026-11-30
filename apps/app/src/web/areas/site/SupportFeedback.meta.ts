import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { SupportFeedback } from "./contact-shared.tsx";
import { request } from "./ContactFields.meta.ts";

export const meta: ComponentMeta<ComponentProps<typeof SupportFeedback>> = {
  args: { request: { ...request, submission: { kind: "sent", reference: "request-41" } } },
  examples: {
    "Retry submission": { request: { ...request, submission: { kind: "failed", message: "The request could not be sent. Your draft is still here." } } },
  },
};
