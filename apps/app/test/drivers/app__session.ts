// spec/app/session.md, "Story: Sign in with a wallet"
import { Effect, Layer } from "effect";
import * as KeyValueStore from "effect/persistence/KeyValueStore";
import { effectDriver } from "vibestack/testing";
import type { Options } from "../../gen/app__session.conformance.ts";
import type { Machine } from "../../gen/app__session.effect.vibe";
import type { Event, Sessions } from "../../gen/app__session.ts";
import { dispatchSession, sessionState } from "../../src/api/session.vibe";

const refused = () => Effect.succeed("refused" as const);
const receive = (_key: string, input: unknown) =>
  dispatchSession(input).pipe(
    Effect.map(() => "accepted" as const),
    Effect.catchTags({ Rejected: refused, NotAnEvent: refused }),
  );

const untouched = (s: Sessions) => s.challenges.length === 0 && s.logins.length === 0;

const observe = () =>
  Effect.map(KeyValueStore.KeyValueStore.use((store) => store.get("session")), (found) => {
    if (found === undefined) return null;
    const state = JSON.parse(found) as Sessions;
    return untouched(state) ? null : state;
  });

export const driver = effectDriver<Event, Sessions | null, Machine | KeyValueStore.KeyValueStore, unknown>(
  Layer.provideMerge(sessionState, KeyValueStore.layerMemory),
  { dispatch: receive, receive, observe },
);

export const options: Options<Sessions | null> = { keys: ["session"], view: (s) => (untouched(s) ? null : s) };
