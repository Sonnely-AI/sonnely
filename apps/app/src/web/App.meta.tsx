import { Layer, ManagedRuntime } from "effect";
import * as KeyValueStore from "effect/persistence/KeyValueStore";
import type { ComponentMeta } from "vibestack/stories";
import type { AppProps } from "./App.tsx";
import { nav } from "./nav.vibe";

const runtime = ManagedRuntime.make(Layer.provide(nav, KeyValueStore.layerMemory));

export const meta: ComponentMeta<AppProps> = {
  args: { path: "/", runtime },
  examples: {
    "Browse the catalog": { path: "/models" },
    "Read the documentation": { path: "/docs/quickstart" },
    "Converse with a model": { path: "/console/chat" },
    "Set up the workspace profile": { path: "/console/settings" },
    "Issue a key": { path: "/console/keys" },
    "Form a team": { path: "/console/teams" },
    "Review request activity": { path: "/console/logs" },
    "Roll usage up": { path: "/console/usage" },
    "Open a payment intent": { path: "/console/billing" },
    "Open a request": { path: "/console/support" },
    "Review customers": { path: "/console/admin/customers" },
  },
};
