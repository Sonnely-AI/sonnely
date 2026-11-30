import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { CommandMenu } from "./command-menu.tsx";

export const meta: ComponentMeta<ComponentProps<typeof CommandMenu>> = {
  args: {
    open: true,
    pages: [
      { id: "chat", title: "Playground", path: "/console/chat" },
      { id: "keys", title: "API keys", path: "/console/keys" },
    ],
  },
  examples: {
    Open: { open: true, inviteUrl: "https://sonnely.com/console?ref=example" },
  },
};
