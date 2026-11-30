import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Effect, Layer, Predicate, Result } from "effect";
import { Base64 } from "effect/encoding";
import * as KeyValueStore from "effect/persistence/KeyValueStore";
import postgres, { type Sql } from "postgres";

export interface PostgresStoreOptions {
  readonly databaseUrl: string;
  readonly migrationDir: string;
  readonly schema?: string;
}

interface PostgresConnection {
  readonly sql: Sql;
  readonly schema: string;
  readonly migrationDir: string;
  readonly lockKey: bigint;
  lockHeld: boolean;
  lockPromise: Promise<void> | undefined;
}

const tableName = "machine_state";
const migrationTableName = "machine_migration";
const migrationDoneKey = "file-import";
export const cutoverMarkerName = ".postgres-cutover";
const archivedSuffix = ".migrated";
const identifierPattern = /^[A-Za-z_][A-Za-z0-9_]*$/;
const advisoryLockWaitMilliseconds = 60_000;

function validSchema(schema: string) {
  if (!identifierPattern.test(schema)) throw new Error(`Invalid PostgreSQL schema name ${schema}`);
  return schema;
}

function lockKeyFor(schema: string) {
  return createHash("sha256").update(`sonnely-machine-state:${schema}`).digest().readBigInt64BE(0);
}

function storeError(method: string, key: string | undefined, cause: unknown) {
  return new KeyValueStore.KeyValueStoreError({
    method,
    key,
    message: key === undefined ? `Unable to ${method} in the PostgreSQL key-value store` : `Unable to ${method} item with key ${key}`,
    cause,
  });
}

function queryCanceled(cause: unknown) {
  return Predicate.isObject(cause) && "code" in cause && cause.code === "57014";
}

async function ensureSingleWriter(connection: PostgresConnection) {
  if (connection.lockHeld) return;
  connection.lockPromise ??= (async () => {
    try {
      await connection.sql.begin(async (sql) => {
        await sql`select set_config('statement_timeout', ${String(advisoryLockWaitMilliseconds)}, true)`;
        await sql`select pg_advisory_lock(${connection.lockKey}::bigint)`;
      });
    } catch (cause) {
      if (queryCanceled(cause)) {
        throw new Error(`Timed out after ${advisoryLockWaitMilliseconds / 1000} seconds waiting for the PostgreSQL machine-state writer lock`, { cause });
      }
      throw cause;
    }
    connection.lockHeld = true;
  })().finally(() => {
    connection.lockPromise = undefined;
  });
  await connection.lockPromise;
}

function decodeFileKey(file: string) {
  try {
    return decodeURIComponent(file);
  } catch {
    return undefined;
  }
}

function missingDirectory(cause: unknown) {
  return Predicate.isObject(cause) && "code" in cause && cause.code === "ENOENT";
}

async function migrationEntries(dir: string) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch (cause) {
    if (missingDirectory(cause)) return [];
    throw cause;
  }
  const migrated = [];
  for (const entry of entries) {
    if (!entry.isFile() || entry.name.startsWith(".write-") || entry.name.endsWith(archivedSuffix) || entry.name === cutoverMarkerName) continue;
    const key = decodeFileKey(entry.name);
    if (key === undefined) continue;
    migrated.push({ file: entry.name, key, value: await readFile(join(dir, entry.name), "utf8") });
  }
  return migrated;
}

async function migrationDone(connection: PostgresConnection) {
  const rows = await connection.sql<{ value: string }[]>`
    select value from ${connection.sql.identifier(connection.schema, migrationTableName)}
    where key = ${migrationDoneKey}
  `;
  return rows.length > 0;
}

async function migrateFiles(connection: PostgresConnection) {
  if (await migrationDone(connection)) return;
  const entries = await migrationEntries(connection.migrationDir);
  await connection.sql.begin(async (sql) => {
    for (const entry of entries) {
      await sql`
        insert into ${sql.identifier(connection.schema, tableName)} (key, value)
        values (${entry.key}, ${entry.value})
        on conflict (key) do nothing
      `;
    }
    await sql`
      insert into ${sql.identifier(connection.schema, migrationTableName)} (key, value)
      values (${migrationDoneKey}, ${new Date().toISOString()})
      on conflict (key) do nothing
    `;
  });
  for (const entry of entries) {
    await rename(join(connection.migrationDir, entry.file), join(connection.migrationDir, entry.file + archivedSuffix)).catch(() => undefined);
  }
}

async function initialize(connection: PostgresConnection) {
  await ensureSingleWriter(connection);
  if (connection.schema !== "public") {
    await connection.sql`create schema if not exists ${connection.sql.identifier(connection.schema)}`;
  }
  await connection.sql`
    create table if not exists ${connection.sql.identifier(connection.schema, tableName)} (
      key text primary key,
      value text not null,
      updated_at timestamptz not null default now()
    )
  `;
  await connection.sql`
    create table if not exists ${connection.sql.identifier(connection.schema, migrationTableName)} (
      key text primary key,
      value text not null
    )
  `;
  await migrateFiles(connection);
  try {
    await mkdir(connection.migrationDir, { recursive: true });
    await writeFile(
      join(connection.migrationDir, cutoverMarkerName),
      `PostgreSQL holds the machine state for this deployment since this boot. Without DATABASE_URL these files are stale: booting the file store against them would roll the state back.\n`,
    );
  } catch (error) {
    Effect.runSync(
      Effect.logWarning(`cutover marker not written to ${connection.migrationDir}: the file-rollback guard is inactive on this deployment`, error).pipe(
        Effect.annotateLogs({ audit: "postgres-cutover", migrationDir: connection.migrationDir }),
      ),
    );
  }
}

function makeConnection(options: PostgresStoreOptions): PostgresConnection {
  const schema = validSchema(options.schema ?? "public");
  const sql = postgres(options.databaseUrl, {
    max: 1,
    idle_timeout: null,
    max_lifetime: null,
    onnotice: false,
    onclose: () => {
      connection.lockHeld = false;
    },
  });
  const connection: PostgresConnection = {
    sql,
    schema,
    migrationDir: options.migrationDir,
    lockKey: lockKeyFor(schema),
    lockHeld: false,
    lockPromise: undefined,
  };
  return connection;
}

function run<A>(connection: PostgresConnection, method: string, key: string | undefined, query: (sql: Sql) => Promise<A>) {
  return Effect.tryPromise({
    try: async () => {
      await ensureSingleWriter(connection);
      return await query(connection.sql);
    },
    catch: (cause) => storeError(method, key, cause),
  });
}

const utf8 = new TextEncoder();

function bytesFromString(value: string) {
  return Result.match(Base64.decode(value), {
    onFailure: () => utf8.encode(value),
    onSuccess: (bytes) => bytes,
  });
}

function makePostgresStore(connection: PostgresConnection) {
  const modifyString = (key: string, f: (value: string) => string) =>
    run(connection, "modify", key, async (sql) =>
      sql.begin(async (tx) => {
        const rows = await tx<{ value: string }[]>`
          select value from ${tx.identifier(connection.schema, tableName)}
          where key = ${key}
          for update
        `;
        const row = rows[0];
        if (row === undefined) return undefined;
        const next = f(row.value);
        await tx`
          update ${tx.identifier(connection.schema, tableName)}
          set value = ${next}, updated_at = now()
          where key = ${key}
        `;
        return next;
      }));

  return KeyValueStore.makeStringOnly({
    get: (key) =>
      run(connection, "get", key, async (sql) => {
        const rows = await sql<{ value: string }[]>`
          select value from ${sql.identifier(connection.schema, tableName)}
          where key = ${key}
        `;
        return rows[0]?.value;
      }),
    set: (key, value) =>
      run(connection, "set", key, async (sql) => {
        await sql`
          insert into ${sql.identifier(connection.schema, tableName)} (key, value)
          values (${key}, ${value})
          on conflict (key) do update
          set value = excluded.value, updated_at = now()
        `;
      }),
    remove: (key) =>
      run(connection, "remove", key, async (sql) => {
        await sql`
          delete from ${sql.identifier(connection.schema, tableName)}
          where key = ${key}
        `;
      }),
    clear: run(connection, "clear", undefined, async (sql) => {
      await sql`delete from ${sql.identifier(connection.schema, tableName)}`;
    }),
    clearPrefix: (prefix) =>
      run(connection, "clearPrefix", prefix, async (sql) => {
        await sql`
          delete from ${sql.identifier(connection.schema, tableName)}
          where starts_with(key, ${prefix})
        `;
      }),
    size: run(connection, "size", undefined, async (sql) => {
      const rows = await sql<{ count: number }[]>`
        select count(*)::int as count from ${sql.identifier(connection.schema, tableName)}
      `;
      return rows[0]?.count ?? 0;
    }),
    keys: run(connection, "keys", undefined, async (sql) => {
      const rows = await sql<{ key: string }[]>`
        select key from ${sql.identifier(connection.schema, tableName)}
      `;
      return rows.map((row) => row.key);
    }),
    modify: modifyString,
    modifyUint8Array: (key, f) =>
      run(connection, "modifyUint8Array", key, async (sql) =>
        sql.begin(async (tx) => {
          const rows = await tx<{ value: string }[]>`
            select value from ${tx.identifier(connection.schema, tableName)}
            where key = ${key}
            for update
          `;
          const row = rows[0];
          if (row === undefined) return undefined;
          const next = f(bytesFromString(row.value));
          await tx`
            update ${tx.identifier(connection.schema, tableName)}
            set value = ${Base64.encode(next)}, updated_at = now()
            where key = ${key}
          `;
          return next;
        })),
  });
}

export function postgresStore(options: PostgresStoreOptions) {
  return Layer.effect(
    KeyValueStore.KeyValueStore,
    Effect.gen(function* () {
      const connection = yield* Effect.acquireRelease(
        Effect.try({
          try: () => makeConnection(options),
          catch: (cause) => storeError("connect", undefined, cause),
        }),
        (connection) => Effect.promise(() => connection.sql.end().catch(() => undefined)),
      );
      yield* Effect.tryPromise({
        try: () => initialize(connection),
        catch: (cause) => storeError("connect", undefined, cause),
      });
      return makePostgresStore(connection);
    }),
  );
}
