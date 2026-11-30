// spec/app/console/index.md, "Story: Choose how this device shows the console"
import { Deferred, Effect, Fiber, Layer, Schema, type Scope, Stream } from "effect";
import * as KeyValueStore from "effect/persistence/KeyValueStore";
import { describe, expect, it } from "vitest";
import { Fleet, fleetLive } from "../src/fleet.vibe";

const layer = Layer.provideMerge(fleetLive, KeyValueStore.layerMemory);

const decodeSettings = Schema.decodeUnknownSync(Schema.Struct({ plain: Schema.Boolean }));

function providePipe<A, E>(program: Effect.Effect<A, E, Fleet | Scope.Scope>): Promise<A> {
  return Effect.runPromise(Effect.scoped(Effect.provide(program, layer)));
}

function overflow(fleet: Fleet.Shape, skip: string) {
  return Effect.gen(function* () {
    for (let index = 0; index < 210; index++) {
      yield* Effect.scoped(fleet.machine("console", "filler-" + skip + "-" + index));
    }
  });
}

function startChanges(fleet: Fleet.Shape, wallet: string) {
  return Effect.gen(function* () {
    const ready = yield* Deferred.make<void>();
    const fiber = yield* Effect.forkChild(Stream.runForEach(fleet.changes("console", wallet), () => Deferred.succeed(ready, undefined)));
    yield* Deferred.await(ready);
    return fiber;
  });
}

describe("fleet machine cache", () => {
  it("evicts the longest-untouched machine past the bound and reloads its state", async () => {
    const program = Effect.gen(function* () {
      const fleet = yield* Fleet;
      const first = yield* Effect.scoped(Effect.gen(function* () {
        const acquired = yield* fleet.machine("console", "wallet-evict");
        yield* acquired.receive({ type: "setPlain", on: false });
        return acquired;
      }));
      yield* overflow(fleet, "a");
      const reloaded = yield* fleet.machine("console", "wallet-evict");
      const state = decodeSettings(yield* reloaded.get());
      return { rebuilt: reloaded !== first, plain: state.plain };
    });
    expect(await providePipe(program)).toEqual({ rebuilt: true, plain: false });
  });

  it("keeps a machine its stream subscribers are listening to", async () => {
    const program = Effect.gen(function* () {
      const fleet = yield* Fleet;
      const first = yield* Effect.scoped(fleet.machine("console", "wallet-streaming"));
      const fiber = yield* startChanges(fleet, "wallet-streaming");
      yield* overflow(fleet, "b");
      const after = yield* fleet.machine("console", "wallet-streaming");
      yield* Fiber.interrupt(fiber);
      return { sameInstance: after === first };
    });
    expect(await providePipe(program)).toEqual({ sameInstance: true });
  });

  it('delivers a settings write to a stream acquired before cache churn (spec/app/console/index.md, "Story: Choose how this device shows the console")', async () => {
    const program = Effect.gen(function* () {
      const fleet = yield* Fleet;
      const first = yield* fleet.machine("console", "wallet-starting-stream");
      for (let index = 0; index < 210; index++) {
        yield* fleet.machine("console", `live-${index}`);
      }
      const ready = yield* Deferred.make<void>();
      const update = yield* Deferred.make<boolean>();
      yield* Effect.forkChild(Stream.runForEach(first.changes, (state) => {
        const snapshot = decodeSettings(state);
        return snapshot.plain ? Deferred.succeed(ready, undefined) : Deferred.succeed(update, snapshot.plain);
      }));
      yield* Deferred.await(ready);
      const writer = yield* fleet.machine("console", "wallet-starting-stream");
      yield* writer.receive({ type: "setPlain", on: false });
      return yield* Effect.timeout(Deferred.await(update), "1 second");
    });
    expect(await providePipe(program)).toBe(false);
  });

  it("evicts once the last subscriber leaves", async () => {
    const program = Effect.gen(function* () {
      const fleet = yield* Fleet;
      const first = yield* Effect.scoped(fleet.machine("console", "wallet-unsubscribed"));
      const fiber = yield* startChanges(fleet, "wallet-unsubscribed");
      yield* Fiber.interrupt(fiber);
      yield* overflow(fleet, "c");
      const after = yield* fleet.machine("console", "wallet-unsubscribed");
      return { rebuilt: after !== first };
    });
    expect(await providePipe(program)).toEqual({ rebuilt: true });
  });
});
