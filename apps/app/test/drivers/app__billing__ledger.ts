import { Effect, Layer } from "effect";
import * as KeyValueStore from "effect/persistence/KeyValueStore";
import { effectDriver } from "vibestack/testing";
import type { Options } from "../../gen/app__billing__ledger.conformance.ts";
import type { Machine } from "../../gen/app__billing__ledger.effect.vibe";
import type { Event, Ledger } from "../../gen/app__billing__ledger.ts";
import { dispatchLedger, ledgerMachine } from "../../src/api/billing.vibe";

const refused = () => Effect.succeed("refused" as const);
const receive = (_key: string, input: unknown) =>
  dispatchLedger(input).pipe(
    Effect.map(() => "accepted" as const),
    Effect.catchTags({ Rejected: refused, NotAnEvent: refused }),
  );

const observe = () =>
  Effect.map(KeyValueStore.KeyValueStore.use((store) => store.get("billing-ledger")), (found) => {
    const l = found === undefined ? null : (JSON.parse(found) as Ledger);
    return l === null || (l.balance === 0 && l.entries.length === 0) ? null : l;
  });

export const driver = effectDriver<Event, Ledger | null, Machine | KeyValueStore.KeyValueStore, unknown>(
  Layer.provideMerge(ledgerMachine(), KeyValueStore.layerMemory),
  { dispatch: receive, receive, observe },
);

export const options: Options<Ledger | null> = {
  keys: ["billing-ledger"],
  view: (l) => (l.balance === 0 && l.entries.length === 0 ? null : l),
};
