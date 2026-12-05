import { Effect, Layer } from "effect";
import * as KeyValueStore from "effect/persistence/KeyValueStore";
import { effectDriver } from "vibestack/testing";
import type { Options } from "../../gen/app__site__incidents.conformance.ts";
import type { Machine } from "../../gen/app__site__incidents.effect.vibe";
import type { Event, IncidentHistory } from "../../gen/app__site__incidents.ts";
import { dispatchIncidents, incidentBoard, incidentHistory } from "../../src/api/site.vibe";

const refused = () => Effect.succeed("refused" as const);
const receive = (_key: string, input: unknown) =>
  dispatchIncidents(input).pipe(
    Effect.map(() => "accepted" as const),
    Effect.catchTags({ Rejected: refused, NotAnEvent: refused }),
  );

const observe = () => incidentBoard();

export const driver = effectDriver<Event, IncidentHistory, Machine | KeyValueStore.KeyValueStore, unknown>(
  Layer.provideMerge(incidentHistory, KeyValueStore.layerMemory),
  { dispatch: receive, receive, observe },
);

export const options: Options<IncidentHistory> = { keys: ["site-incidents"] };
