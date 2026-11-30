import type { ComponentMeta } from "vibestack/stories";

export const meta: ComponentMeta<Record<never, never>> = {
  decorator: (story) => <main>{story()}</main>,
};
