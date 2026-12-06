// spec/app/admin/crm.md, "Story: Keep customer relationship state"
import { Effect, Layer } from "effect";
import * as KeyValueStore from "effect/persistence/KeyValueStore";
import { effectDriver } from "vibestack/testing";
import type { Options } from "../../gen/app__admin__crm.conformance.ts";
import type { Machine } from "../../gen/app__admin__crm.effect.vibe";
import type { Crm, Event } from "../../gen/app__admin__crm.ts";
import { crm, dispatchCrm } from "../../src/api/admin.vibe";

const refused = () => Effect.succeed("refused" as const);
const receive = (_key: string, input: unknown) =>
  dispatchCrm(input).pipe(
    Effect.map(() => "accepted" as const),
    Effect.catchTags({ Rejected: refused, NotAnEvent: refused }),
  );

const untouched = (c: Crm) =>
  c.profiles.length === 0 && c.activities.length === 0 && c.tasks.length === 0 &&
  c.flags.length === 0 && c.segments.length === 0 && c.adjustments.length === 0;

const observe = () =>
  Effect.map(KeyValueStore.KeyValueStore.use((store) => store.get("admin-crm")), (found) => {
    if (found === undefined) return null;
    const state = JSON.parse(found) as Crm;
    return untouched(state) ? null : state;
  });

export const driver = effectDriver<Event, Crm | null, Machine | KeyValueStore.KeyValueStore, unknown>(
  Layer.provideMerge(crm, KeyValueStore.layerMemory),
  { dispatch: receive, receive, observe },
);

export const options: Options<Crm | null> = { keys: ["admin-crm"], view: (c) => (untouched(c) ? null : c) };
