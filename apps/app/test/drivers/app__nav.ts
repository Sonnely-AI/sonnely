import { Effect } from "effect";
import { effectDriver } from "vibestack/testing";
import type { Options } from "../../gen/app__nav.conformance.ts";
import type { Machine } from "../../gen/app__nav.effect.vibe";
import type { Event, Nav } from "../../gen/app__nav.ts";
import { currentNavigation, dispatch, nav } from "../../src/web/nav.vibe";

const refused = () => Effect.succeed("refused" as const);
const receive = (_key: string, input: unknown) =>
  dispatch(input).pipe(
    Effect.map(() => "accepted" as const),
    Effect.catchTags({ Rejected: refused, NotAnEvent: refused }),
  );

const observe = () => Effect.map(currentNavigation(), (state) =>
  state.back.length === 0 && state.page.tag === "Home" ? null : state,
);

export const driver = effectDriver<Event, Nav | null, Machine, unknown>(
  nav,
  { dispatch: receive, receive, observe },
);

export const options: Options<Nav | null> = { keys: ["nav"], view: (n) => (n.back.length === 0 && n.page.tag === "Home" ? null : n) };
