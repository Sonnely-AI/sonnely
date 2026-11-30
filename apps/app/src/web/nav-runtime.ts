import type { ManagedRuntime } from "effect";
import { createContext } from "react";
import type { Machine } from "../../gen/app__nav.effect.vibe";

export type NavRuntime = ManagedRuntime.ManagedRuntime<Machine, unknown>;

export const NavigationRuntime = createContext<NavRuntime | null>(null);
