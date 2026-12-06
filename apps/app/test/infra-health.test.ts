// spec/app/site/index.md, "Story: Check the service status"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ConfigProvider, Layer, Scheduler } from "effect";
import { HttpRouter, HttpServer } from "effect/http";
import { afterEach, describe, expect, it, vi } from "vitest";
import { healthApi } from "../src/api/health.vibe";
import { store } from "../src/serve.vibe";

const treasury = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";
const rpc = "https://solana-ready.test";
const mainnetGenesis = "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d";
const devnetGenesis = "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG";
const billingEnv = {
  SOLANA_BILLING_CLUSTER: "mainnet",
  SOLANA_TREASURY: treasury,
  SOLANA_RPC_URL: rpc,
  NEAR_AI_API_KEY: "near-readiness-key",
};

const cleanups: Array<() => void | Promise<void>> = [];

function makeHealthApi(env: Record<string, string>) {
  const dir = mkdtempSync(join(process.cwd(), ".tmp-health-"));
  cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
  const scheduler = Layer.succeed(Scheduler.Scheduler, new Scheduler.MixedScheduler("sync"));
  const appLayer = Layer.provideMerge(healthApi, store(dir)).pipe(
    Layer.provide(HttpServer.layerServices),
    Layer.provideMerge(scheduler),
    Layer.provideMerge(Layer.succeed(ConfigProvider.ConfigProvider, ConfigProvider.fromEnvRecord(env))),
  );
  const app = HttpRouter.toWebHandler(appLayer);
  cleanups.push(() => app.dispose());
  return { handler: app.handler, dir };
}

interface ReadyBody {
  ok: boolean;
  checks: Record<string, boolean>;
  providerCredentials: "unconfigured" | "unverified";
}

type DependencyBehavior = {
  rpc?: "ok" | "wrong-chain" | "down";
  providerStatus?: number;
  invalidCatalog?: boolean;
};

function stubDependencies(behavior: DependencyBehavior = {}) {
  const calls: string[] = [];
  const authorizations: string[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    calls.push(request.method + " " + request.url);
    if (request.url === rpc + "/") {
      if (behavior.rpc === "down") throw new Error("black hole");
      const { id } = await request.json() as { id: string };
      return Response.json({
        jsonrpc: "2.0",
        id,
        result: behavior.rpc === "wrong-chain" ? devnetGenesis : mainnetGenesis,
      });
    }
    if (request.method === "GET" && request.url.endsWith("/v1/models")) {
      const authorization = request.headers.get("authorization");
      if (authorization !== null) authorizations.push(authorization);
      return Response.json(behavior.invalidCatalog === true ? { status: "error" } : { data: [{ id: "provider-model" }] }, {
        status: behavior.providerStatus ?? 200,
      });
    }
    throw new Error("unexpected readiness dependency request: " + request.url);
  });
  return { calls, authorizations };
}

async function ready(handler: (request: Request) => Promise<Response>) {
  const response = await handler(new Request("http://localhost/api/ready"));
  return { status: response.status, body: await response.json() as ReadyBody };
}

afterEach(async () => {
  vi.unstubAllGlobals();
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

describe("health and readiness", () => {
  it("answers shallow liveness without any checks", async () => {
    const { handler } = makeHealthApi({});
    const response = await handler(new Request("http://localhost/api/health"));
    expect({ status: response.status, body: (await response.json()) as unknown }).toEqual({
      status: 200,
      body: { ok: true, service: "sonnely" },
    });
  });

  it("is ready when local state, Solana and active public catalogs pass the checks", async () => {
    const dependencies = stubDependencies();
    const { handler } = makeHealthApi({
      ...billingEnv,
      PHALA_AI_API_KEY: "phala-readiness-key",
      TINFOIL_API_KEY: "tinfoil-readiness-key",
      SONNELY_PAUSED_PROVIDERS: "tinfoil",
    });
    const first = await ready(handler);
    expect({ status: first.status, ...first.body }).toEqual({
      status: 200,
      ok: true,
      checks: {
        store: true,
        ledger: true,
        session: true,
        admin: true,
        billingConfig: true,
        treasury: true,
        solanaRpc: true,
        providersConfigured: true,
        providerCatalogs: true,
      },
      providerCredentials: "unverified",
    });
    expect(dependencies.calls.toSorted()).toEqual([
      "GET https://cloud-api.near.ai/v1/models",
      "GET https://inference.phala.com/v1/models",
      "POST " + rpc + "/",
    ]);
    expect(dependencies.authorizations).toEqual([]);

    const concurrent = await Promise.all(Array.from({ length: 8 }, () => ready(handler)));
    expect(concurrent.map((result) => result.status)).toEqual(Array.from({ length: 8 }, () => 200));
    expect(dependencies.calls).toHaveLength(3);
  });

  it("is unready when a critical machine state does not decode", async () => {
    stubDependencies();
    const { handler, dir } = makeHealthApi(billingEnv);
    writeFileSync(join(dir, "session"), "not json at all");
    const result = await ready(handler);
    expect({ status: result.status, ok: result.body.ok, session: result.body.checks.session, ledger: result.body.checks.ledger }).toEqual({
      status: 503,
      ok: false,
      session: false,
      ledger: true,
    });
  });

  it("is unready when billing is not configured", async () => {
    const { handler } = makeHealthApi({});
    const result = await ready(handler);
    expect({
      status: result.status,
      ok: result.body.ok,
      billingConfig: result.body.checks.billingConfig,
      treasury: result.body.checks.treasury,
      solanaRpc: result.body.checks.solanaRpc,
      providerCredentials: result.body.providerCredentials,
      providersConfigured: result.body.checks.providersConfigured,
      providerCatalogs: result.body.checks.providerCatalogs,
      store: result.body.checks.store,
    }).toEqual({
      status: 503,
      ok: false,
      billingConfig: false,
      treasury: false,
      solanaRpc: false,
      providerCredentials: "unconfigured",
      providersConfigured: false,
      providerCatalogs: false,
      store: true,
    });
  });

  it("is unready when the Solana RPC is unreachable", async () => {
    stubDependencies({ rpc: "down" });
    const { handler } = makeHealthApi(billingEnv);
    const result = await ready(handler);
    expect({ status: result.status, solanaRpc: result.body.checks.solanaRpc, providerCatalogs: result.body.checks.providerCatalogs }).toEqual({
      status: 503,
      solanaRpc: false,
      providerCatalogs: true,
    });
  });

  it("is unready when the Solana RPC is on another chain", async () => {
    stubDependencies({ rpc: "wrong-chain" });
    const { handler } = makeHealthApi(billingEnv);
    const result = await ready(handler);
    expect({ status: result.status, solanaRpc: result.body.checks.solanaRpc }).toEqual({
      status: 503,
      solanaRpc: false,
    });
  });

  it("is unready when the treasury is not a Solana address", async () => {
    stubDependencies();
    const { handler } = makeHealthApi({ ...billingEnv, SOLANA_TREASURY: "not-a-wallet" });
    const result = await ready(handler);
    expect({ status: result.status, treasury: result.body.checks.treasury, solanaRpc: result.body.checks.solanaRpc }).toEqual({
      status: 503,
      treasury: false,
      solanaRpc: true,
    });
  });

  it.each([{ providerStatus: 401 }, { providerStatus: 400 }, { providerStatus: 422 }, { invalidCatalog: true }])(
    "is unready when an active provider catalog fails with %j",
    async (behavior) => {
      stubDependencies(behavior);
      const { handler } = makeHealthApi(billingEnv);
      const result = await ready(handler);
      expect({
        status: result.status,
        configured: result.body.checks.providersConfigured,
        catalogs: result.body.checks.providerCatalogs,
        credentials: result.body.providerCredentials,
        solanaRpc: result.body.checks.solanaRpc,
      }).toEqual({ status: 503, configured: true, catalogs: false, credentials: "unverified", solanaRpc: true });
    },
  );

  it("caches failed dependency checks within the readiness ttl", async () => {
    let down = true;
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init);
      calls.push(request.url);
      if (request.url === rpc + "/") {
        if (down) throw new Error("black hole");
        const { id } = await request.json() as { id: string };
        return Response.json({ jsonrpc: "2.0", id, result: mainnetGenesis });
      }
      return Response.json({ data: [{ id: "provider-model" }] });
    });
    const { handler } = makeHealthApi(billingEnv);
    const first = await ready(handler);
    down = false;
    const second = await ready(handler);
    expect({ first: first.body.checks.solanaRpc, second: second.body.checks.solanaRpc, calls: calls.length }).toEqual({
      first: false,
      second: false,
      calls: 2,
    });
  });
});
