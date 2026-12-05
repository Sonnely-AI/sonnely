// spec/app/admin/operators.md, "Story: Grant and revoke access"; spec/app/billing/deposits.md, "Story: Open a payment intent"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { ConfigProvider, Effect, Exit, Layer } from "effect";
import { HttpRouter, HttpServer, HttpServerResponse } from "effect/http";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { listening, serve, validateStartup } from "../src/serve.vibe";

const operator = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";
const support = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";

const validProduction: Record<string, string> = {
  NODE_ENV: "production",
  SONNELY_ADMIN_WALLETS: operator,
  SONNELY_SUPPORT_WALLETS: support,
  SONNELY_PUBLIC_INFERENCE: "true",
  NEAR_AI_API_KEY: "near-key",
  SOLANA_BILLING_CLUSTER: "mainnet",
  SOLANA_TREASURY: operator,
  SOLANA_RPC_URL: "https://rpc.example.test",
};

function runWith(env: Record<string, string>) {
  return Effect.runPromise(
    Effect.exit(
      validateStartup().pipe(
        Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromEnvRecord(env)),
      ),
    ),
  );
}

describe("production startup validation", () => {
  it("does nothing outside production", async () => {
    expect(Exit.isSuccess(await runWith({ NODE_ENV: "development" }))).toBe(true);
  });

  it("fails fast when production has no operator seed and no billing config", async () => {
    const exit = await runWith({ NODE_ENV: "production" });
    expect(Exit.isFailure(exit)).toBe(true);
  });

  it("refuses production when all configured inference providers are paused", async () => {
    const exit = await runWith({ ...validProduction, SONNELY_PAUSED_PROVIDERS: "near-ai" });
    expect(Exit.isFailure(exit)).toBe(true);
  });

  it("fails fast when an operator seed is not a Solana wallet", async () => {
    const exit = await runWith({ ...validProduction, SONNELY_SUPPORT_WALLETS: "not-a-wallet" });
    expect(Exit.isFailure(exit)).toBe(true);
  });

  it("accepts multiple configured administrator wallets", async () => {
    const exit = await runWith({ ...validProduction, SONNELY_ADMIN_WALLETS: `${operator}, ${support}` });
    expect(Exit.isSuccess(exit)).toBe(true);
  });

  it("fails fast when support and finance seeds exist without any admin", async () => {
    const rest = { ...validProduction } as Record<string, string>;
    delete rest.SONNELY_ADMIN_WALLETS;
    const exit = await runWith({ ...rest, SONNELY_FINANCE_WALLETS: support });
    expect(Exit.isFailure(exit)).toBe(true);
  });

  it("fails fast when the cluster is not mainnet", async () => {
    const exit = await runWith({ ...validProduction, SOLANA_BILLING_CLUSTER: "devnet" });
    expect(Exit.isFailure(exit)).toBe(true);
  });

  it("fails fast without a treasury or rpc endpoint", async () => {
    const rest = { ...validProduction } as Record<string, string>;
    delete rest.SOLANA_TREASURY;
    delete rest.SOLANA_RPC_URL;
    const exit = await runWith(rest);
    expect(Exit.isFailure(exit)).toBe(true);
  });

  it("fails fast when no inference provider key is set", async () => {
    const rest = { ...validProduction } as Record<string, string>;
    delete rest.NEAR_AI_API_KEY;
    const exit = await runWith(rest);
    expect(Exit.isFailure(exit)).toBe(true);
  });

  it("fails fast when every keyed provider is paused", async () => {
    const exit = await runWith({ ...validProduction, SONNELY_PAUSED_PROVIDERS: "near-ai" });
    expect(Exit.isFailure(exit)).toBe(true);
  });

  it("passes with one unpaused provider key among several", async () => {
    const exit = await runWith({ ...validProduction, SONNELY_PAUSED_PROVIDERS: "near-ai", TINFOIL_API_KEY: "tinfoil-key" });
    expect(Exit.isSuccess(exit)).toBe(true);
  });

  it("fails fast when the public inference kill switch leaves no provider usable", async () => {
    const rest = { ...validProduction } as Record<string, string>;
    delete rest.SONNELY_PUBLIC_INFERENCE;
    const exit = await runWith(rest);
    expect(Exit.isFailure(exit)).toBe(true);
  });

  it("passes with operators, mainnet, treasury, rpc and a usable provider", async () => {
    expect(Exit.isSuccess(await runWith(validProduction))).toBe(true);
  });
});


it('serves real deep links and uses the app recovery page for missing navigation URLs (spec/app/nav.md, "Story: Move around")', async () => {
  const web = mkdtempSync(join(tmpdir(), "sonnely-static-routing-"));
  mkdirSync(join(web, "assets"));
  writeFileSync(join(web, "index.html"), "<!doctype html><title>Sonnely</title>");
  writeFileSync(join(web, "assets", "client.js"), "export default true;");
  const api = HttpRouter.add("GET", "/api/fixture", HttpServerResponse.text("ok"));
  const server = serve(web, listening(0), api, Layer.empty);
  try {
    const responses = await Effect.runPromise(Effect.scoped(Effect.gen(function* () {
      const { address } = yield* HttpServer.HttpServer;
      if (!("port" in address)) throw new Error("Expected a local TCP address");
      return yield* Effect.promise(() => Promise.all([
        "/models/near-ai/anthropic/claude-fable-5",
        "/models/provider/model.v2",
        "/docs/api",
        "/docs/missing",
        "/blog/missing",
        "/blog",
        "/inference",
        "/observability",
        "/chat?mode=image",
        "/video?job=local-ref",
        "/pricing",
        "/models",
        "/unrecognized-page",
        "/console/admin/customers",
        "/assets/client.js",
        "/assets/missing.js",
        "/assets/missing",
        "/api/fixture",
        "/api/missing",
      ].map((path) => fetch(`http://127.0.0.1:${address.port}${path}`, {
        headers: { accept: "text/html" }, signal: AbortSignal.timeout(3_000), redirect: "manual",
      }).then(async (response) => {
        const body = await response.text();
        return [response.status, response.headers.get("location") ?? body.includes("<title>Sonnely</title>")];
      }))));
    }).pipe(Effect.provide(server), Effect.provide(NodeServices.layer))));
    expect(responses).toEqual([
      [200, true], [404, true], [200, true], [404, true], [404, true], [404, true], [404, true], [404, true],
      [200, true], [308, "/chat?job=local-ref&mode=video"], [308, "/models#pricing"], [200, true], [404, true], [200, true], [200, false], [404, false], [404, false], [200, false], [404, false],
    ]);
  } finally {
    rmSync(web, { recursive: true, force: true });
  }
});

const railwayExpectationsSchema = z.object({
  project: z.string().min(1),
  service: z.object({
    name: z.string().min(1),
    port: z.number().int().positive(),
    healthcheckPath: z.string().regex(/^\//),
    healthcheckTimeoutSeconds: z.number().positive(),
    drainingSeconds: z.number().positive(),
  }),
  persistence: z.object({
    volumeMountPath: z.string().regex(/^\//),
    database: z.object({
      type: z.literal("postgresql"),
      urlVariable: z.string().min(1),
      writerLockTimeoutSeconds: z.number().positive(),
    }),
  }),
  release: z.object({
    dockerfile: z.string().min(1),
    entrypoint: z.string().min(1),
    containerHealthcheckStartPeriodSeconds: z.number().positive(),
    gracefulShutdownSeconds: z.number().positive(),
  }),
});

function numericLiteral(source: string, pattern: RegExp) {
  const match = source.match(pattern);
  return match ? Number(match[1].replaceAll("_", "")) : Number.NaN;
}

it('keeps the Railway service, persistence and healthcheck contract aligned with the release artifacts (spec/app/site/index.md, "Story: Check the service status"; spec/app/usage.md, "Story: Meter a request")', () => {
  const root = fileURLToPath(new URL("../../..", import.meta.url));
  const expectations = railwayExpectationsSchema.parse(JSON.parse(readFileSync(join(root, "deploy/railway/expectations.json"), "utf8")));
  const dockerfile = readFileSync(join(root, expectations.release.dockerfile), "utf8");
  const entrypoint = readFileSync(join(root, expectations.release.entrypoint), "utf8");
  const compose = readFileSync(join(root, "deploy/phala/docker-compose.yml"), "utf8");
  const server = readFileSync(join(root, "apps/app/src/serve.vibe"), "utf8");
  const postgresStore = readFileSync(join(root, "apps/app/src/postgres-store.vibe"), "utf8");
  const health = readFileSync(join(root, "apps/app/src/api/health.vibe"), "utf8");
  const mount = expectations.persistence.volumeMountPath;
  const databaseVariable = expectations.persistence.database.urlVariable;
  const containerStartPeriodSeconds = numericLiteral(dockerfile, /--start-period=(\d+)s/);
  const writerLockTimeoutSeconds = numericLiteral(postgresStore, /advisoryLockWaitMilliseconds = ([\d_]+)/) / 1000;
  const gracefulShutdownSeconds = numericLiteral(server, /drainUnderRailwaySigtermWindow = "(\d+) seconds"/);

  expect({
    port: numericLiteral(dockerfile, /PORT=(\d+)/),
    dockerfileHealthchecksServicePath: dockerfile.includes(expectations.service.healthcheckPath),
    routerServesHealthcheck: health.includes(`"/api/health", health()`),
    containerStartPeriodSeconds,
    writerLockTimeoutSeconds,
    gracefulShutdownSeconds,
    healthcheckTimeoutCoversWriterLock: expectations.service.healthcheckTimeoutSeconds > writerLockTimeoutSeconds,
    containerStartPeriodCoversWriterLock: containerStartPeriodSeconds > writerLockTimeoutSeconds,
    drainingCoversGracefulShutdown: expectations.service.drainingSeconds > gracefulShutdownSeconds,
    postgresStoreImplementsExpectedDatabase: postgresStore.includes("pg_advisory_lock"),
    entrypointUsesVolumeMount: entrypoint.includes(`data_dir=${mount}`),
    entrypointDropsPrivileges: entrypoint.includes("setpriv") && entrypoint.includes("node_uid") && entrypoint.includes("node_gid"),
    composeMountsVolume: compose.includes(`- data:${mount}`),
    composeForwardsDatabase: compose.includes(`${databaseVariable}:`) && compose.includes(`${databaseVariable}:-`),
    releaseFilesMatch: dockerfile.includes(expectations.release.entrypoint) && dockerfile.includes('ENTRYPOINT ["/usr/local/bin/railway-entrypoint"]'),
  }).toEqual({
    port: expectations.service.port,
    dockerfileHealthchecksServicePath: true,
    routerServesHealthcheck: true,
    containerStartPeriodSeconds: expectations.release.containerHealthcheckStartPeriodSeconds,
    writerLockTimeoutSeconds: expectations.persistence.database.writerLockTimeoutSeconds,
    gracefulShutdownSeconds: expectations.release.gracefulShutdownSeconds,
    healthcheckTimeoutCoversWriterLock: true,
    containerStartPeriodCoversWriterLock: true,
    drainingCoversGracefulShutdown: true,
    postgresStoreImplementsExpectedDatabase: true,
    entrypointUsesVolumeMount: true,
    entrypointDropsPrivileges: true,
    composeMountsVolume: true,
    composeForwardsDatabase: true,
    releaseFilesMatch: true,
  });
});
