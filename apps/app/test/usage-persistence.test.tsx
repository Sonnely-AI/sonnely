// spec/app/usage.md, "Rows are never removed and settled rows never change"
import { Effect, Layer } from "effect";
import { describe, expect, it } from "vitest";
import * as Usage from "../gen/app__usage.effect.vibe";
import { store } from "../src/serve.vibe";
import { mkdtempSync, readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const wallet = "w1";
const pad = "x".repeat(2000);

function recordEvent(ref: string) {
  return {
    type: "record" as const,
    id: ref,
    time: 1000,
    keyName: pad,
    keyId: "",
    project: "",
    model: "deepseek-ai/DeepSeek-V4.1",
    provider: "NearAI" as const,
    cost: 100,
  };
}

function usageLayer(dir: string) {
  return Layer.provide(Usage.stored("usage"), store(dir));
}

function writeRow(layer: Layer.Layer<Usage.Machine, unknown>, ref: string) {
  return Effect.runPromise(
    Effect.gen(function* () {
      const usage = yield* Usage.Machine;
      yield* usage.send(recordEvent(ref), wallet);
    }).pipe(Effect.provide(layer), Effect.catch(() => Effect.void)),
  );
}

describe("usage machine persistence", () => {
  // spec/app/usage.md, "Story: Meter a request"
  it("keeps rows across a machine reload from the same volume", async () => {
    const dir = mkdtempSync(join(tmpdir(), "usage-restart-"));
    const layer = usageLayer(dir);
    await writeRow(layer, "restart-1");
    const read = await Effect.runPromise(
      Effect.gen(function* () {
        const usage = yield* Usage.Machine;
        return yield* usage.get();
      }).pipe(Effect.provide(usageLayer(dir))),
    );
    expect(read.rows.map((row) => row.id)).toEqual(["restart-1"]);
  });

  // spec/app/usage.md, "Rows are never removed and settled rows never change"
  it("never corrupts the stored state when two writers send at the same instant", async () => {
    const dir = mkdtempSync(join(tmpdir(), "usage-race-"));
    const writer = fileURLToPath(new URL("./usage-store-writer.ts", import.meta.url));
    const run = (id: number) => {
      const child = spawn(process.execPath, ["--import", "vibelang/register", writer, dir, String(id), "80"], { stdio: "ignore" });
      return new Promise<number>((resolve, reject) => {
        child.on("exit", (code) => resolve(code ?? 1));
        child.on("error", reject);
      });
    };
    const exits = await Promise.all([run(1), run(2)]);
    expect(exits).toEqual([0, 0]);
    const content = readFileSync(join(dir, "usage"), "utf8");
    const parsed = JSON.parse(content) as { rows: Array<{ writer: number; seq: number }> };
    const writers = parsed.rows.map((row) => row.writer);
    expect({
      rows: parsed.rows.length,
      writer1: parsed.rows.filter((row) => row.writer === 1).length,
      writer2: parsed.rows.filter((row) => row.writer === 2).length,
      batches: [new Set(writers.slice(0, 80)).size, new Set(writers.slice(80)).size, new Set(writers).size],
    }).toEqual({ rows: 160, writer1: 80, writer2: 80, batches: [1, 1, 2] });
  }, 60_000);

  // spec/app/usage.md, "Rows are never removed and settled rows never change"
  it("recovers committed rows and writer ownership after a crashed writer", async () => {
    const dir = mkdtempSync(join(tmpdir(), "usage-crash-"));
    const writer = fileURLToPath(new URL("./usage-store-writer.ts", import.meta.url));
    const run = (id: number, iterations: string) => {
      const child = spawn(process.execPath, ["--import", "vibelang/register", writer, dir, String(id), iterations], { stdio: "ignore" });
      return new Promise<number>((resolve, reject) => {
        child.on("exit", (code) => resolve(code ?? 1));
        child.on("error", reject);
      });
    };
    expect(await run(1, "1")).toBe(0);

    const holder = spawn(process.execPath, ["--import", "vibelang/register", writer, dir, "holder", "hold"], { stdio: ["pipe", "pipe", "ignore"] });
    await new Promise<void>((resolve, reject) => {
      holder.once("error", reject);
      holder.once("exit", () => reject(new Error("writer holder exited before locking")));
      holder.stdout?.once("data", () => resolve());
    });
    const stopped = new Promise<void>((resolve, reject) => {
      holder.once("error", reject);
      holder.once("exit", () => resolve());
    });
    holder.kill("SIGKILL");
    await stopped;

    expect(await run(2, "1")).toBe(0);
    const parsed = JSON.parse(readFileSync(join(dir, "usage"), "utf8")) as { rows: Array<{ writer: number; seq: number }> };
    expect(parsed.rows.map((row) => [row.writer, row.seq])).toEqual([[1, 0], [2, 0]]);
  }, 30_000);
});
