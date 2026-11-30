import { Effect } from "effect";
import { effectDriver } from "vibestack/testing";
import type { Options } from "../../gen/app__site.conformance.ts";
import type { Machine } from "../../gen/app__site.effect.vibe";
import type { Board, Event } from "../../gen/app__site.ts";
import { board, dispatch, site } from "../../src/api/site.vibe";

const refused = () => Effect.succeed("refused" as const);
const receive = (_key: string, input: unknown) =>
  dispatch(input).pipe(
    Effect.map(() => "accepted" as const),
    Effect.catchTags({ Rejected: refused, NotAnEvent: refused }),
  );

const observe = () => board();

export const driver = effectDriver<Event, Board, Machine, unknown>(
  site,
  { dispatch: receive, receive, observe },
);

export const options: Options<Board> = { keys: ["site"] };
