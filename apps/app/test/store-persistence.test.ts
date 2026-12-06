// spec/app/usage.md, "Story: Meter a request"
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { randomUUID } from "node:crypto";
import { ConfigProvider, Effect, Exit, Layer, Scope } from "effect";
import * as KeyValueStore from "effect/persistence/KeyValueStore";
import postgres from "postgres";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { cutoverMarkerName } from "../src/file-writer.vibe";
import { postgresStore } from "../src/postgres-store.vibe";
import { stateStore, store } from "../src/store.vibe";

const cleanups: Array<() => void | Promise<void>> = [];

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

function tempDir(prefix: string) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function testSchema(name: string) {
  return `kv_test_${name}_${randomUUID().replaceAll("-", "")}`;
}

async function dropSchema(databaseUrl: string, schema: string) {
  const sql = postgres(databaseUrl, { max: 1, onnotice: false });
  try {
    await sql`drop schema if exists ${sql.identifier(schema)} cascade`;
  } finally {
    await sql.end();
  }
}

function usePostgresSchema(databaseUrl: string, name: string) {
  const schema = testSchema(name);
  cleanups.push(() => dropSchema(databaseUrl, schema));
  return schema;
}

interface StoreExercise {
  readonly alphaBefore: string | undefined;
  readonly missing: string | undefined;
  readonly binaryBefore: number[] | undefined;
  readonly sizeBefore: number;
  readonly keysBefore: readonly string[];
  readonly hasAlpha: boolean;
  readonly modified: string | undefined;
  readonly alphaAfter: string | undefined;
  readonly modifiedBinary: number[] | undefined;
  readonly binaryAfter: number[] | undefined;
  readonly alphaRemoved: string | undefined;
  readonly keysAfterPrefix: readonly string[];
  readonly sizeEnd: number;
  readonly isEmptyEnd: boolean;
}

const expectedExercise: StoreExercise = {
  alphaBefore: "one",
  missing: undefined,
  binaryBefore: [0, 1, 250],
  sizeBefore: 4,
  keysBefore: ["alpha", "binary", "prefix-one", "prefix-two"],
  hasAlpha: true,
  modified: "ONE",
  alphaAfter: "ONE",
  modifiedBinary: [0, 1, 250, 7],
  binaryAfter: [0, 1, 250, 7],
  alphaRemoved: undefined,
  keysAfterPrefix: ["binary"],
  sizeEnd: 0,
  isEmptyEnd: true,
};

function byteList(value: Uint8Array | undefined) {
  return value === undefined ? undefined : Array.from(value);
}

async function exerciseStore(layer: Layer.Layer<KeyValueStore.KeyValueStore, unknown, never>): Promise<StoreExercise> {
  return Effect.runPromise(
    Effect.gen(function* () {
      const kv = yield* KeyValueStore.KeyValueStore;
      yield* kv.set("alpha", "one");
      yield* kv.set("prefix-one", "1");
      yield* kv.set("prefix-two", "2");
      yield* kv.set("binary", new Uint8Array([0, 1, 250]));
      const alphaBefore = yield* kv.get("alpha");
      const missing = yield* kv.get("missing");
      const binaryBefore = yield* kv.getUint8Array("binary");
      const sizeBefore = yield* kv.size;
      const keysBefore = [...(yield* kv.keys)].sort();
      const hasAlpha = yield* kv.has("alpha");
      const modified = yield* kv.modify("alpha", (value) => value.toUpperCase());
      const alphaAfter = yield* kv.get("alpha");
      const modifiedBinary = yield* kv.modifyUint8Array("binary", (value) => {
        const next = new Uint8Array(value.length + 1);
        next.set(value);
        next[value.length] = 7;
        return next;
      });
      const binaryAfter = yield* kv.getUint8Array("binary");
      yield* kv.remove("alpha");
      const alphaRemoved = yield* kv.get("alpha");
      yield* kv.clearPrefix("prefix-");
      const keysAfterPrefix = [...(yield* kv.keys)].sort();
      yield* kv.clear;
      const sizeEnd = yield* kv.size;
      const isEmptyEnd = yield* kv.isEmpty;
      return {
        alphaBefore,
        missing,
        binaryBefore: byteList(binaryBefore),
        sizeBefore,
        keysBefore,
        hasAlpha,
        modified,
        alphaAfter,
        modifiedBinary: byteList(modifiedBinary),
        binaryAfter: byteList(binaryAfter),
        alphaRemoved,
        keysAfterPrefix,
        sizeEnd,
        isEmptyEnd,
      };
    }).pipe(Effect.provide(layer)),
  );
}

const runCommand = promisify(execFile);

async function startDisposablePostgres() {
  const directory = mkdtempSync("/tmp/sonnely-pg-");
  const data = join(directory, "data");
  const log = join(directory, "postgres.log");
  const port = "5432";
  const user = "sonnely_test";
  const close = async () => {
    if (existsSync(join(data, "postmaster.pid"))) {
      await runCommand("pg_ctl", ["-D", data, "-m", "fast", "-w", "-t", "20", "stop"]);
    }
    rmSync(directory, { recursive: true, force: true });
  };

  try {
    await runCommand("initdb", [
      "-D", data, "--encoding=UTF8", "--locale=C", "--username", user,
      "--auth-local=trust", "--auth-host=scram-sha-256",
    ], { timeout: 30_000 });
    await runCommand("pg_ctl", [
      "-D", data, "-l", log, "-w", "-t", "20",
      "-o", `-c listen_addresses='' -c unix_socket_directories=${directory} -c unix_socket_permissions=0700 -p ${port}`,
      "start",
    ]);
  } catch (cause) {
    const details = existsSync(log) ? `\n${readFileSync(log, "utf8").trim()}` : "";
    const startupError = new Error(`Could not start disposable PostgreSQL. Ensure initdb and pg_ctl are on PATH.${details}`, { cause });
    try {
      await close();
    } catch (cleanupError) {
      throw new AggregateError([startupError, cleanupError], "Could not start or clean up disposable PostgreSQL", { cause: cleanupError });
    }
    throw startupError;
  }

  const settings = new URLSearchParams({ host: directory, port, sslmode: "disable" });
  return { url: `postgresql://${user}@/postgres?${settings}`, close };
}

describe("machine state persistence (spec/app/usage.md, \"Story: Meter a request\")", () => {
  it("keeps the file store conformance baseline", async () => {
    expect(await exerciseStore(store(tempDir("sonnely-file-store-")))).toEqual(expectedExercise);
  });

  function fileState(dir: string, nodeEnvironment: string) {
    return stateStore(dir).pipe(Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({ NODE_ENV: nodeEnvironment }))));
  }

  it("falls back to the file store when DATABASE_URL is absent", async () => {
    const dir = tempDir("sonnely-fallback-store-");
    await Effect.runPromise(
      Effect.gen(function* () {
        const kv = yield* KeyValueStore.KeyValueStore;
        yield* kv.set("fallback-key", "file-value");
      }).pipe(Effect.provide(fileState(dir, "development"))),
    );
    expect(readFileSync(join(dir, "fallback-key"), "utf8")).toBe("file-value");
  });

  async function openWriter(dir: string) {
    const scope = Scope.makeUnsafe();
    const close = () => Effect.runPromise(Scope.close(scope, Exit.void));
    cleanups.push(close);
    const context = await Effect.runPromise(Layer.build(store(dir)).pipe(Effect.provideService(Scope.Scope, scope)));
    return { writer: Effect.provide(KeyValueStore.KeyValueStore, context), close };
  }

  it("waits for the file writer lock and hands it to a second instance after release", async () => {
    const dir = tempDir("sonnely-file-writer-");
    const first = await openWriter(dir);
    let secondFinished = false;
    const secondOutcome = Effect.runPromise(Effect.scoped(Layer.build(store(dir)))).then(
      () => {
        secondFinished = true;
        return "acquired";
      },
      () => {
        secondFinished = true;
        return "failed";
      },
    );
    await Effect.runPromise(Effect.sleep("100 millis"));
    const waiting = !secondFinished;
    await first.close();
    const handover = await secondOutcome;
    expect({ waiting, handover }).toEqual({ waiting: true, handover: "acquired" });
  });

  it("recovers committed file state without exposing an interrupted write", async () => {
    const dir = tempDir("sonnely-interrupted-write-");
    writeFileSync(join(dir, "usage"), "committed");
    const staging = join(dir, ".write-interrupted");
    mkdirSync(staging);
    await expect(Effect.runPromise(Effect.scoped(Layer.build(store(dir))))).rejects.toThrow();
    rmSync(staging, { recursive: true });
    writeFileSync(staging, "partial");
    const recovered = await Effect.runPromise(
      Effect.gen(function* () {
        const kv = yield* KeyValueStore.KeyValueStore;
        return { usage: yield* kv.get("usage"), keys: yield* kv.keys, size: yield* kv.size };
      }).pipe(Effect.provide(store(dir))),
    );
    expect({ recovered, stagingExists: existsSync(join(dir, ".write-interrupted")) }).toEqual({
      recovered: { usage: "committed", keys: ["usage"], size: 1 },
      stagingExists: false,
    });
  });

  it("refuses the file fallback in production once PostgreSQL holds the state", async () => {
    const dir = tempDir("sonnely-cutover-refused-");
    const first = await openWriter(dir);
    const fallback = Effect.runPromise(KeyValueStore.KeyValueStore.pipe(Effect.provide(fileState(dir, "production"))));
    const refused = expect(fallback).rejects.toThrow(/stale pre-migration state/);
    await Effect.runPromise(Effect.sleep("100 millis"));
    writeFileSync(join(dir, cutoverMarkerName), "migrated");
    await first.close();
    await refused;
  });

  it("still boots the file store outside production with the marker present", async () => {
    const dir = tempDir("sonnely-cutover-dev-");
    writeFileSync(join(dir, cutoverMarkerName), "migrated");
    const written = await Effect.runPromise(
      Effect.gen(function* () {
        const kv = yield* KeyValueStore.KeyValueStore;
        yield* kv.set("dev-key", "dev-value");
        return true;
      }).pipe(Effect.provide(fileState(dir, "development"))),
    );
    expect({ written, file: readFileSync(join(dir, "dev-key"), "utf8") }).toEqual({ written: true, file: "dev-value" });
  });

  describe("PostgreSQL", () => {
    let url: string;

    beforeAll(async () => {
      const fixture = await startDisposablePostgres();
      url = fixture.url;
      return fixture.close;
    }, 60_000);

    it("matches the file store behavior", async () => {
      const schema = usePostgresSchema(url, "conformance");
      const postgresResult = await exerciseStore(postgresStore({ databaseUrl: url, migrationDir: tempDir("sonnely-pg-empty-"), schema }));
      const fileResult = await exerciseStore(store(tempDir("sonnely-file-compare-")));
      expect({ postgres: postgresResult, file: fileResult }).toEqual({ postgres: expectedExercise, file: expectedExercise });
    });

    it("imports existing files without overwriting PostgreSQL state", async () => {
      const schema = usePostgresSchema(url, "migration");
      const dir = tempDir("sonnely-pg-migration-");
      writeFileSync(join(dir, "usage"), JSON.stringify({ rows: [{ id: "file-row" }] }));
      writeFileSync(join(dir, "console%3Awallet"), JSON.stringify({ owner: "wallet" }));
      writeFileSync(join(dir, ".write-stale"), JSON.stringify({ stale: true }));
      writeFileSync(join(dir, ".writer-notes"), "application-value");
      const setup = postgres(url, { max: 1, onnotice: false });
      try {
        await setup`create schema if not exists ${setup.identifier(schema)}`;
        await setup`
          create table ${setup.identifier(schema, "machine_state")} (
            key text primary key,
            value text not null,
            updated_at timestamptz not null default now()
          )
        `;
        await setup`insert into ${setup.identifier(schema, "machine_state")} (key, value) values (${"usage"}, ${JSON.stringify({ rows: [{ id: "database-row" }] })})`;
      } finally {
        await setup.end();
      }
      const first = await openWriter(dir);
      const artifactKey = "video-job/wallet/ref/mp4";
      const artifact = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112, 105, 115, 111, 109, 250]);
      const migrated = Effect.runPromise(
        Effect.gen(function* () {
          const kv = yield* KeyValueStore.KeyValueStore;
          return {
            usage: yield* kv.get("usage"),
            console: yield* kv.get("console:wallet"),
            artifact: yield* kv.getUint8Array(artifactKey),
            staging: yield* kv.get(".write-stale"),
            writer: yield* kv.get(".writer.sqlite"),
            notes: yield* kv.get(".writer-notes"),
            finalWrite: yield* kv.get("settled-before-cutover"),
          };
        }).pipe(Effect.provide(postgresStore({ databaseUrl: url, migrationDir: dir, schema }))),
      );
      await Effect.runPromise(Effect.sleep("100 millis"));
      const markerWhileOwned = existsSync(join(dir, cutoverMarkerName));
      await Effect.runPromise(first.writer.pipe(Effect.flatMap((kv) => Effect.gen(function* () {
        yield* kv.set("settled-before-cutover", "committed");
        yield* kv.set(artifactKey, artifact);
      }))));
      await first.close();
      expect({ markerWhileOwned, rows: await migrated }).toEqual({
        markerWhileOwned: false,
        rows: {
          usage: JSON.stringify({ rows: [{ id: "database-row" }] }),
          console: JSON.stringify({ owner: "wallet" }),
          artifact,
          staging: undefined,
          writer: undefined,
          notes: "application-value",
          finalWrite: "committed",
        },
      });
    });

    it("never resurrects a key deleted from PostgreSQL after the import", async () => {
      const schema = usePostgresSchema(url, "resurrection");
      const dir = tempDir("sonnely-pg-resurrection-");
      writeFileSync(join(dir, "usage"), JSON.stringify({ rows: [{ id: "file-row" }] }));
      writeFileSync(join(dir, "session"), JSON.stringify({ logins: [] }));
      const boot = () =>
        Effect.runPromise(
          Effect.gen(function* () {
            const kv = yield* KeyValueStore.KeyValueStore;
            return { usage: yield* kv.get("usage"), session: yield* kv.get("session") };
          }).pipe(Effect.provide(postgresStore({ databaseUrl: url, migrationDir: dir, schema }))),
        );
      const first = await boot();
      expect(first.usage).toBe(JSON.stringify({ rows: [{ id: "file-row" }] }));
      expect({ original: existsSync(join(dir, "usage")), archived: existsSync(join(dir, "usage.migrated")) }).toEqual({
        original: false,
        archived: true,
      });
      const setup = postgres(url, { max: 1, onnotice: false });
      try {
        await setup`delete from ${setup.identifier(schema, "machine_state")} where key = ${"usage"}`;
      } finally {
        await setup.end();
      }
      const second = await boot();
      expect({ usage: second.usage, session: second.session, markerFile: existsSync(join(dir, cutoverMarkerName)) }).toEqual({
        usage: undefined,
        session: JSON.stringify({ logins: [] }),
        markerFile: true,
      });
    });

    it("waits for the writer lock and hands it to a second instance after release", async () => {
      const schema = usePostgresSchema(url, "writer_lock");
      const migrationDir = tempDir("sonnely-pg-writer-");
      const options = { databaseUrl: url, migrationDir, schema };
      const firstScope = Scope.makeUnsafe();
      cleanups.push(async () => {
        if (firstScope.state._tag !== "Closed") await Effect.runPromise(Scope.close(firstScope, Exit.void));
      });
      await Effect.runPromise(Layer.build(postgresStore(options)).pipe(Effect.provideService(Scope.Scope, firstScope)));
      let secondFinished = false;
      const secondOutcome = Effect.runPromise(Effect.scoped(Layer.build(postgresStore(options)))).then(
        () => {
          secondFinished = true;
          return "acquired";
        },
        () => {
          secondFinished = true;
          return "failed";
        },
      );
      await Effect.runPromise(Effect.sleep("50 millis"));
      const waiting = !secondFinished;
      await Effect.runPromise(Scope.close(firstScope, Exit.void));
      const handover = await secondOutcome;
      expect({ waiting, handover }).toEqual({ waiting: true, handover: "acquired" });
    });
  });
});
