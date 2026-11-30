import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import { contactDestinations, type ContactFields, type SupportRequestController } from "./contact-shared.tsx";

export const request: SupportRequestController = {
  destination: contactDestinations[0],
  topicId: "workspace",
  email: "workspace@example.org",
  message: "The usage export is missing one completed request.",
  drafts: { workspace: "", billing: "", partnership: "", feedback: "" },
  fieldErrors: {},
  sessionState: { kind: "ready", wallet: "11111111111111111111111111111111" },
  submission: { kind: "idle" },
  cluster: "devnet",
  chooseTopic: () => {},
  updateEmail: () => {},
  updateMessage: () => {},
  submit: () => Promise.resolve(),
  signIn: () => Promise.resolve(false),
  signOut: () => Promise.resolve(false),
};

export const meta: ComponentMeta<ComponentProps<typeof ContactFields>> = {
  args: { request },
  examples: {
    "Email validation": { request: { ...request, email: "workspace@", fieldErrors: { email: "Enter a valid email address." } } },
  },
};
