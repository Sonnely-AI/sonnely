import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { TicketList } from "./support.tsx";

export const meta: ComponentMeta<ComponentProps<typeof TicketList>> = {
  args: {
    rows: [{
      id: "request-41",
      account: "11111111111111111111111111111111",
      email: "workspace@example.org",
      topic: "Workspace support",
      message: "A completed request is missing from our usage export.",
      state: "open",
      opened: 1795564800000,
      updated: 1795565700000,
      replyCount: 0,
      assignedWallet: undefined,
    }],
  },
  examples: { "Empty queue": { rows: [] } },
};
