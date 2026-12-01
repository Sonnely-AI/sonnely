import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import { models } from "./areas/console/playground-data.ts";
import type { ModelChoices } from "./model-selector.tsx";

const choices = models.slice(0, 3).map(({ id, name, mark, type }) => ({ id, name, mark, detail: type }));

export const meta: ComponentMeta<ComponentProps<typeof ModelChoices>> = {
  args: { choices, selected: choices[0]?.id, pick: () => undefined },
};
