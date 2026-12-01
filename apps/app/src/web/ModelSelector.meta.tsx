import type { ComponentProps } from "react";
import type { ComponentMeta } from "vibestack/stories";
import { models } from "./areas/console/playground-data.ts";
import type { ModelSelector } from "./model-selector.tsx";

const choices = models.slice(0, 3).map(({ id, name }) => ({ id, name }));

export const meta: ComponentMeta<ComponentProps<typeof ModelSelector>> = {
  args: { label: "Chat model", choices, selected: choices[0]?.id, emptyLabel: "No models available", pick: () => undefined },
};
