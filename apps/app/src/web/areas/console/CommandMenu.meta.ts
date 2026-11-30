import { KeyRound, MessageSquare } from "lucide-react";
import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { CommandMenu } from "./command-menu.tsx";

export const meta: ComponentMeta<ComponentProps<typeof CommandMenu>> = {
  args: {
    open: true,
    pages: [
      { title: "Playground", path: "/console/chat", Icon: MessageSquare },
      { title: "API keys", path: "/console/keys", Icon: KeyRound },
    ],
  },
};
