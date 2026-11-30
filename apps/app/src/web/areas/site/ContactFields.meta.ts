import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { ContactFields } from "./contact-shared.tsx";

export const meta: ComponentMeta<ComponentProps<typeof ContactFields>> = {
  args: {
    topicId: "workspace",
    email: "workspace@example.org",
    message: "The usage export is missing one completed request.",
    fieldErrors: {},
  },
  examples: {
    "Email validation": { email: "workspace@", fieldErrors: { email: "Enter a valid email address." } },
  },
};
