import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { CreditRecovery } from "./credit-recovery.tsx";

export const meta: ComponentMeta<ComponentProps<typeof CreditRecovery>> = {
  args: {
    busy: false,
    data: {
      held: [{
        id: "request-081",
        wallet: "11111111111111111111111111111111",
        model: "deepseek-r1",
        created: 1795564800000,
        cost: 42_000,
        status: "unreported",
        providerRequest: "provider-081",
        kind: "usage",
      }],
      recent: [],
    },
  },
  examples: {
    "Queue unavailable": { data: null },
    "Queue empty": { data: { held: [], recent: [] } },
    "Video review": {
      data: {
        held: [{
          id: "video-081",
          wallet: "11111111111111111111111111111111",
          videoRef: "video-081",
          created: 1795564800000,
          cost: 42_000,
          status: "pending",
          kind: "video",
        }],
        recent: [],
      },
    },
  },
};
