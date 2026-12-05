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
}

type DependencyBehavior = {
  rpc?: "ok" | "wrong-chain" | "down";
  providerStatus?: number;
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
    if (request.url.endsWith("/v1/chat/completions")) {
      authorizations.push(request.headers.get("authorization") ?? "");
      return Response.json({ error: "messages must be an array" }, { status: behavior.providerStatus ?? 400 });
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

  it("is ready when local state, Solana and provider credentials pass deep checks", async () => {
    const dependencies = stubDependencies();
    const { handler } = makeHealthApi(billingEnv);
    const first = await ready(handler);
    expect({ status: first.status, ok: first.body.ok, checks: first.body.checks }).toEqual({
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
        providerCredentials: true,
      },
    });
    expect(dependencies.calls).toHaveLength(2);
    expect(dependencies.authorizations).toEqual(["Bearer near-readiness-key"]);

    const second = await ready(handler);
    expect(second.body.ok).toBe(true);
    expect(dependencies.calls).toHaveLength(2);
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
      providerCredentials: result.body.checks.providerCredentials,
      store: result.body.checks.store,
    }).toEqual({
      status: 503,
      ok: false,
      billingConfig: false,
      treasury: false,
      solanaRpc: false,
      providerCredentials: false,
      store: true,
    });
  });

  it("is unready when the Solana RPC is unreachable", async () => {
    stubDependencies({ rpc: "down" });
    const { handler } = makeHealthApi(billingEnv);
    const result = await ready(handler);
    expect({ status: result.status, solanaRpc: result.body.checks.solanaRpc, providerCredentials: result.body.checks.providerCredentials }).toEqual({
      status: 503,
      solanaRpc: false,
      providerCredentials: true,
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

  it("is unready when a configured provider credential is rejected", async () => {
    stubDependencies({ providerStatus: 401 });
    const { handler } = makeHealthApi(billingEnv);
    const result = await ready(handler);
    expect({ status: result.status, providerCredentials: result.body.checks.providerCredentials, solanaRpc: result.body.checks.solanaRpc }).toEqual({
      status: 503,
      providerCredentials: false,
      solanaRpc: true,
    });
  });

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
      return Response.json({ error: "messages must be an array" }, { status: 400 });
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
