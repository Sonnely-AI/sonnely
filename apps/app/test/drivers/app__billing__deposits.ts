import { Effect, Layer } from "effect";
import * as KeyValueStore from "effect/persistence/KeyValueStore";
import { effectDriver } from "vibestack/testing";
import type { Options } from "../../gen/app__billing__deposits.conformance.ts";
import type { Machine } from "../../gen/app__billing__deposits.effect.vibe";
import type { Deposits, Event } from "../../gen/app__billing__deposits.ts";
import { depositsMachine, dispatchDeposits } from "../../src/api/billing.vibe";

const refused = () => Effect.succeed("refused" as const);
const receive = (_key: string, input: unknown) =>
  dispatchDeposits(input).pipe(
    Effect.map(() => "accepted" as const),
    Effect.catchTags({ Rejected: refused, NotAnEvent: refused }),
  );

const observe = () =>
  Effect.map(KeyValueStore.KeyValueStore.use((store) => store.get("billing-deposits")), (found) => {
    const d = found === undefined ? null : (JSON.parse(found) as Deposits);
    return d === null || d.intents.length === 0 ? null : d;
  });

export const driver = effectDriver<Event, Deposits | null, Machine | KeyValueStore.KeyValueStore, unknown>(
  Layer.provideMerge(depositsMachine(), KeyValueStore.layerMemory),
  { dispatch: receive, receive, observe },
);

export const options: Options<Deposits | null> = {
  keys: ["billing-deposits"],
  view: (d) => (d.intents.length === 0 ? null : d),
};
