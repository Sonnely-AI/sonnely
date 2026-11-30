import { Button } from "@repo/ui";
import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import type { CorrespondenceHero } from "./CorrespondenceHero.tsx";

import { correspondenceAction } from "./CorrespondenceHero.tsx";

export const meta: ComponentMeta<ComponentProps<typeof CorrespondenceHero>> = {
  args: {
    eyebrow: "Sonnely support",
    title: "Talk to the team",
    description: "Get help with your workspace or a request.",
    brief: { title: "Support desk", rows: [["Scope", "Workspace and billing"], ["Channel", "Request thread"]] },
    children: <Button asChild><a className={correspondenceAction} href="/console/support">Open support</a></Button>,
  },
};
