// spec/app/gateway/realtime.md, "Story: Run a metered realtime transcription"
import { Effect } from "effect";
import { effectDriver } from "vibestack/testing";
import type { Options } from "../../gen/app__gateway__realtime.conformance.ts";
import type { Machine } from "../../gen/app__gateway__realtime.effect.vibe";
import type { Event, RealtimeSession } from "../../gen/app__gateway__realtime.ts";
import { dispatchRealtime, observeRealtime, realtimeMachine } from "../../src/api/realtime.vibe";

const refused = () => Effect.succeed("refused" as const);
const receive = (_key: string, input: unknown) =>
  dispatchRealtime(input).pipe(
    Effect.map(() => "accepted" as const),
    Effect.catchTags({ Rejected: refused, NotAnEvent: refused }),
  );

export const driver = effectDriver<Event, RealtimeSession, Machine, unknown>(
  realtimeMachine,
  { dispatch: receive, receive, observe: observeRealtime },
);

export const options: Options<RealtimeSession> = { keys: ["realtime"] };
