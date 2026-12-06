// spec/app/console/logs.md, "Served requests are recorded newest first"
import { ConfigProvider, Effect, Layer } from "effect";
import * as KeyValueStore from "effect/persistence/KeyValueStore";
import { TestClock } from "effect/testing";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as Usage from "../gen/app__usage.effect.vibe";
import * as Requests from "../gen/app__gateway__requests.effect.vibe";
import { parseState, sampleEntries, sampleHistory, visible, type Logs } from "../gen/app__console__logs.ts";
import { scanServed } from "../src/api/console/logs.vibe";
import { Fleet, fleetLive } from "../src/fleet.vibe";
import { requestLogCsv } from "../src/web/areas/console/logs-shared.tsx";

const wallet = "logs-pipeline-wallet";
const model = "deepseek-ai/DeepSeek-V4.1-Flash-1017";
const keyRecord = { id: "key-hash", prefix: "sonnely_live_test", status: "Active" as const, spendLimit: -1, spent: 0 };
const dayMs = 86_400_000;

function stateLayer() {
  return Layer.provideMerge(
    Layer.mergeAll(Usage.stored("logs-pipeline-usage"), Requests.stored("logs-pipeline-requests"), fleetLive),
    KeyValueStore.layerMemory,
  );
}

function readLogs() {
  return Effect.gen(function* () {
    const found = yield* KeyValueStore.KeyValueStore.use((kv) => kv.get("console__logs:" + wallet));
    return found === undefined ? undefined : (JSON.parse(found) as Logs);
  });
}

function providePipe<A, E, R>(program: Effect.Effect<A, E, R>): Promise<A> {
  return Effect.runPromise(
    program.pipe(Effect.provide(stateLayer()), Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromEnv())) as Effect.Effect<A, E, never>,
  );
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("console logs pipeline", () => {
  // spec/app/console/logs.md, "Served requests are recorded newest first"
  it("records a settled request on the owning wallet's logs machine", async () => {
    const now = Date.now();
    const program = Effect.gen(function* () {
      const requests = yield* Requests.Machine;
      yield* requests.send({ type: "open", ref: "ref-complete", key: keyRecord, endpoint: "ChatCompletions", model, stream: false });
      const usage = yield* Usage.Machine;
      yield* usage.send({ type: "record", id: "ref-complete", time: now - 500, keyName: "Console", keyId: "", project: "", model, provider: "NearAI", cost: 50 }, wallet);
      yield* usage.send({ type: "charge", provider: "NearAI", id: "ref-complete", input: 10, output: 5, cached: -1, cost: 42, providerMs: 120 }, wallet);
      yield* scanServed(yield* usage.get(), new Map());
      return yield* readLogs();
    });
    const logs = await providePipe(program);
    const entry = logs?.entries.find((row) => row.id === "ref-complete");
    expect(entry).toMatchObject({
      model,
      provider: "near-ai",
      endpoint: "chat/completions",
      keyName: "Console",
      status: "Complete",
      input: 10,
      output: 5,
      cost: 42,
      durationMs: 120,
      ageDays: 0,
      time: now - 500,
    });
  });

  // spec/app/console/logs.md, "Real history starts empty; sample rows are non-production seeds"
  it("opens local workspaces with the spec sample history", async () => {
    vi.stubEnv("NODE_ENV", "test");
    const program = Effect.gen(function* () {
      return yield* Effect.scoped(Effect.gen(function* () {
        const fleet = yield* Fleet;
        const machine = yield* fleet.machine("console__logs", wallet);
        const state = parseState(yield* machine.get());
        if (state === undefined) throw new Error("logs machine returned no state");
        return state;
      }));
    });
    const logs = await providePipe(program);
    expect(logs.entries.map((entry) => entry.id)).toEqual(sampleEntries.map((entry) => entry.id));
  });

  // spec/app/console/logs.md, "Real history starts empty; sample rows are non-production seeds"
  it("keeps production exports to served rows and distinguishes batch endpoint identity", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const now = Date.now();
    const program = Effect.gen(function* () {
      const requests = yield* Requests.Machine;
      yield* requests.send({ type: "open", ref: "ref-production-chat", key: keyRecord, endpoint: "ChatCompletions", model, stream: false });
      yield* requests.send({ type: "open", ref: "ref-production-batch", key: keyRecord, endpoint: "BatchChatCompletions", model, stream: false });
      const usage = yield* Usage.Machine;
      for (const id of ["ref-production-chat", "ref-production-batch"]) {
        yield* usage.send({ type: "record", id, time: now - 500, keyName: "CI", keyId: "", project: "", model, provider: "NearAI", cost: 50 }, wallet);
        yield* usage.send({ type: "charge", provider: "NearAI", id, input: 10, output: 5, cached: -1, cost: 42, providerMs: 120 }, wallet);
      }
      const kv = yield* KeyValueStore.KeyValueStore;
      yield* kv.set("console__logs:" + wallet, JSON.stringify(sampleHistory));
      yield* scanServed(yield* usage.get(), new Map());
      return yield* readLogs();
    });
    const logs = await providePipe(program);
    expect(logs).toBeDefined();
    if (logs === undefined) throw new Error("production logs were not written");
    const rows = visible(logs);
    const endpoints = new Map(rows.map((row) => [row.id, row.endpoint]));
    expect(endpoints).toEqual(
      new Map([
        ["ref-production-chat", "chat/completions"],
        ["ref-production-batch", "batch/chat"],
      ]),
    );
    const sampleIds = new Set(sampleEntries.map((entry) => entry.id));
    expect(rows).toHaveLength(2);
    expect(rows.some((row) => sampleIds.has(row.id))).toBe(false);
    const csvRows = requestLogCsv(rows)
      .trim()
      .split("\r\n")
      .slice(1)
      .map((line) => line.split(","));
    const csvById = new Map(csvRows.map((columns) => [columns[0], columns]));
    expect(csvById.size).toBe(2);
    expect(csvById.get("ref-production-chat")?.[4]).toBe("chat/completions");
    expect(csvById.get("ref-production-batch")?.[4]).toBe("batch/chat");
  });

  // spec/app/console/logs.md, "Request ids are never repeated"
  it("records failed rows, derives age from the row's time and leaves pending rows out", async () => {
    const now = Date.now();
    const program = Effect.gen(function* () {
      const requests = yield* Requests.Machine;
      yield* requests.send({ type: "open", ref: "ref-failed", key: keyRecord, endpoint: "ResponsesApi", model: "z-ai/glm-5.3", stream: true });
      const usage = yield* Usage.Machine;
      yield* usage.send({ type: "record", id: "ref-failed", time: now - 2 * dayMs, keyName: "ci", keyId: "", project: "", model: "z-ai/glm-5.3", provider: "Phala", cost: 30 }, wallet);
      yield* usage.send({ type: "record", id: "ref-pending", time: now, keyName: "ci", keyId: "", project: "", model: "z-ai/glm-5.3", provider: "Phala", cost: 30 }, wallet);
      yield* usage.send({ type: "release", id: "ref-failed" }, wallet);
      const projected = new Map<string, Usage.Row["status"]>();
      yield* scanServed(yield* usage.get(), projected);
      yield* scanServed(yield* usage.get(), projected);
      return yield* readLogs();
    });
    const logs = await providePipe(program);
    const failed = logs?.entries.find((row) => row.id === "ref-failed");
    const pending = logs?.entries.find((row) => row.id === "ref-pending");
    expect({ failed, pending, count: logs?.entries.filter((row) => row.id === "ref-failed").length }).toMatchObject({
      failed: { status: "Failed", cost: 0, endpoint: "responses", provider: "phala", ageDays: 2 },
      pending: undefined,
      count: 1,
    });
  });

  // spec/app/console/logs.md, "Request ids are never repeated"
  it("never double-records when the scan replays with an empty projection cache", async () => {
    const now = Date.now();
    const program = Effect.gen(function* () {
      const requests = yield* Requests.Machine;
      yield* requests.send({ type: "open", ref: "ref-once", key: keyRecord, endpoint: "ChatCompletions", model, stream: false });
      const usage = yield* Usage.Machine;
      yield* usage.send({ type: "record", id: "ref-once", time: now, keyName: "Console", keyId: "", project: "", model, provider: "NearAI", cost: 50 }, wallet);
      yield* usage.send({ type: "charge", provider: "NearAI", id: "ref-once", input: 3, output: 2, cached: -1, cost: 5, providerMs: 40 }, wallet);
      const state = yield* usage.get();
      yield* scanServed(state, new Map());
      yield* scanServed(state, new Map());
      return yield* readLogs();
    });
    const logs = await providePipe(program);
    expect(logs?.entries.filter((row) => row.id === "ref-once")).toHaveLength(1);
  });

  // spec/app/console/logs.md, "Served requests are recorded newest first"
  it("retries a row whose write died and keeps scanning past it", async () => {
    const now = Date.now();
    const other = "logs-pipeline-other-wallet";
    const program = Effect.gen(function* () {
      const requests = yield* Requests.Machine;
      yield* requests.send({ type: "open", ref: "ref-retry", key: keyRecord, endpoint: "ChatCompletions", model, stream: false });
      yield* requests.send({ type: "open", ref: "ref-after", key: keyRecord, endpoint: "ChatCompletions", model, stream: false });
      const usage = yield* Usage.Machine;
      yield* usage.send({ type: "record", id: "ref-retry", time: now, keyName: "ci", keyId: "", project: "", model, provider: "NearAI", cost: 50 }, wallet);
      yield* usage.send({ type: "charge", provider: "NearAI", id: "ref-retry", input: 3, output: 2, cached: -1, cost: 5, providerMs: 40 }, wallet);
      yield* usage.send({ type: "record", id: "ref-after", time: now, keyName: "ci", keyId: "", project: "", model, provider: "NearAI", cost: 50 }, other);
      yield* usage.send({ type: "charge", provider: "NearAI", id: "ref-after", input: 3, output: 2, cached: -1, cost: 5, providerMs: 40 }, other);
      const kv = yield* KeyValueStore.KeyValueStore;
      yield* kv.set("console__logs:" + wallet, "corrupt state that cannot decode");
      const projected = new Map<string, Usage.Row["status"]>();
      const state = yield* usage.get();
      yield* scanServed(state, projected);
      const blockedYetScanning = {
        retried: (yield* kv.get("console__logs:" + wallet)) === "corrupt state that cannot decode",
        afterRecorded: (yield* kv.get("console__logs:" + other))?.includes("ref-after") ?? false,
        retrySeen: projected.has("ref-retry"),
      };
      yield* kv.remove("console__logs:" + wallet);
      yield* scanServed(yield* usage.get(), projected);
      return {
        blockedYetScanning,
        recovered: (yield* kv.get("console__logs:" + wallet))?.includes("ref-retry") ?? false,
      };
    });
    expect(await providePipe(program)).toEqual({
      blockedYetScanning: { retried: true, afterRecorded: true, retrySeen: false },
      recovered: true,
    });
  });

  // spec/app/console/logs.md, "A held request can settle on its existing row"
  it("projects current and replayed held-credit decisions without replacing older log entries", async () => {
    const now = 1_764_000_000_000;
    const program = Effect.gen(function* () {
      yield* TestClock.setTime(now);
      const usage = yield* Usage.Machine;
      for (const id of ["ref-release", "ref-collect"]) {
        yield* usage.send({ type: "record", id, time: now, keyName: "ci", keyId: "", project: "", model, provider: "NearAI", cost: 50 }, wallet);
        yield* usage.send({ type: "unreported", provider: "NearAI", id, input: 3, output: 2, cost: 40 }, wallet);
      }
      const projected = new Map<string, Usage.Row["status"]>();
      yield* scanServed(yield* usage.get(), projected);
      const before = (yield* readLogs())?.entries.filter((row) => row.id === "ref-release" || row.id === "ref-collect") ?? [];

      yield* usage.send({ type: "resolveHeld", id: "ref-release", cost: 0, now }, wallet);
      yield* scanServed(yield* usage.get(), projected);
      const released = (yield* readLogs())?.entries.find((row) => row.id === "ref-release");
      yield* TestClock.setTime(now + 8 * dayMs);
      yield* usage.send({ type: "resolveHeld", id: "ref-collect", cost: 25, now: now + 8 * dayMs }, wallet);
      yield* scanServed(yield* usage.get(), new Map());
      yield* scanServed(yield* usage.get(), new Map());
      const after = (yield* readLogs())?.entries.filter((row) => row.id === "ref-release" || row.id === "ref-collect");
      return { before, released, after };
    });
    const { before, released, after } = await providePipe(program.pipe(Effect.provide(TestClock.layer())));
    expect(before.map(({ id, status, input, output, cost }) => ({ id, status, input, output, cost }))).toEqual([
      { id: "ref-collect", status: "Unreported", input: 3, output: 2, cost: 40 },
      { id: "ref-release", status: "Unreported", input: 3, output: 2, cost: 40 },
    ]);
    const expectedRelease = { ...before[1], status: "Failed", cost: 0 };
    expect(released).toEqual(expectedRelease);
    expect(after).toEqual([{ ...before[0], status: "Complete", cost: 25 }, expectedRelease]);
  });

  // spec/app/console/logs.md, "Served requests are recorded newest first"
  it("leaves terminal rows older than the seven-day scan window out", async () => {
    const now = Date.now();
    const program = Effect.gen(function* () {
      const requests = yield* Requests.Machine;
      yield* requests.send({ type: "open", ref: "ref-ancient", key: keyRecord, endpoint: "ChatCompletions", model, stream: false });
      const usage = yield* Usage.Machine;
      yield* usage.send({ type: "record", id: "ref-ancient", time: now - 8 * dayMs, keyName: "ci", keyId: "", project: "", model, provider: "NearAI", cost: 50 }, wallet);
      yield* usage.send({ type: "charge", provider: "NearAI", id: "ref-ancient", input: 3, output: 2, cached: -1, cost: 5, providerMs: 40 }, wallet);
      yield* scanServed(yield* usage.get(), new Map());
      return yield* readLogs();
    });
    const logs = await providePipe(program);
    expect((logs?.entries ?? []).filter((row) => row.id === "ref-ancient")).toHaveLength(0);
  });
});
