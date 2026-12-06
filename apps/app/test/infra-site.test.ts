// spec/app/site/index.md, "Story: Check the service status"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Clock, ConfigProvider, Effect, Exit, Layer, Scheduler, Scope } from "effect";
import { TestClock } from "effect/testing";
import { FetchHttpClient, HttpRouter, HttpServer } from "effect/http";
import { afterEach, describe, expect, it, vi } from "vitest";
import { initial, parseState } from "../gen/app__site.ts";
import { sessionDigest } from "../src/api/session/signin.ts";
import { siteApi } from "../src/api/site.vibe";
import { applicationState } from "../src/main.vibe";

const operator = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";
const outsider = "DjVE6JNiYq52M37YLBjLvDSMaVG9eRQFRkPRCPwdJnn";
const operatorToken = "site-operator-session";
const outsiderToken = "site-outsider-session";
const member = "4vMsoUT2BWatFweudnQM1xedRLKEJgM8v4z2o2o9c2d";
const memberToken = "site-member-session";
const support = "11111111111111111111111111111111";
const supportToken = "site-support-session";
const cleanups: Array<() => void | Promise<void>> = [];

function writeState(dir: string) {
  writeFileSync(join(dir, "session"), JSON.stringify({
    challenges: [],
    logins: [
      { digest: sessionDigest(operatorToken), nonce: "nonce", wallet: operator, createdAt: 1, expiresAt: Date.now() + 60_000, state: "LoginActive" },
      { digest: sessionDigest(outsiderToken), nonce: "nonce", wallet: outsider, createdAt: 1, expiresAt: Date.now() + 60_000, state: "LoginActive" },
      { digest: sessionDigest(memberToken), nonce: "nonce", wallet: member, createdAt: 1, expiresAt: Date.now() + 60_000, state: "LoginActive" },
      { digest: sessionDigest(supportToken), nonce: "nonce", wallet: support, createdAt: 1, expiresAt: Date.now() + 60_000, state: "LoginActive" },
    ],
  }));
  writeFileSync(join(dir, "admin"), JSON.stringify({
    ops: { roster: [{ wallet: operator, role: "Admin" }, { wallet: member, role: "Member" }, { wallet: support, role: "Support" }] },
    records: [],
    audit: [],
  }));
}

function makeSiteDirectory() {
  const dir = mkdtempSync(join(process.cwd(), ".tmp-site-api-"));
  cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
  writeState(dir);
  return dir;
}

function startSiteApi(dir: string, config: Record<string, string> = {}, providerFetch?: typeof fetch, clock?: Clock.Clock) {
  const scheduler = Layer.succeed(Scheduler.Scheduler, new Scheduler.MixedScheduler("sync"));
  const appLayer = Layer.provideMerge(siteApi, applicationState(dir)).pipe(
    Layer.provide(HttpServer.layerServices),
    Layer.provideMerge(scheduler),
    Layer.provideMerge(ConfigProvider.layer(ConfigProvider.fromEnvRecord(config))),
    Layer.provideMerge(providerFetch === undefined ? Layer.empty : Layer.succeed(FetchHttpClient.Fetch, providerFetch)),
    Layer.provideMerge(clock === undefined ? Layer.empty : Layer.succeed(Clock.Clock, clock)),
  );
  const app = HttpRouter.toWebHandler(appLayer);
  cleanups.push(() => app.dispose());
  return app;
}

function makeSiteApi(config: Record<string, string> = {}, providerFetch?: typeof fetch, clock?: Clock.Clock) {
  return startSiteApi(makeSiteDirectory(), config, providerFetch, clock).handler;
}

function statusState(value: unknown) {
  return parseState({ ...initial, status: value })?.status;
}

function incidentState(value: unknown) {
  const state = parseState({ ...initial, history: value })?.history;
  if (!state) throw new Error("invalid incident state");
  return state;
}

function incidentPost(path: string, value: unknown, token?: string) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (token !== undefined) headers.cookie = "sonnely_session=" + token;
  return new Request("http://localhost" + path, {
    method: "POST",
    headers,
    body: JSON.stringify(value),
  });
}

function probe(token?: string) {
  return new Request("http://localhost/api/site/status", {
    method: "POST",
    headers: token == undefined ? {} : { cookie: "sonnely_session=" + token },
  });
}

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
  vi.unstubAllGlobals();
});

describe("site status probes", () => {
  // spec/app/site/index.md, "The board waits for its first report, then shows the latest"
  it("keeps the machine read public", async () => {
    const handler = makeSiteApi();
    const response = await handler(new Request("http://localhost/api/machines/site"));
    expect(response.status).toBe(200);
  });

  it("refuses an anonymous probe request", async () => {
    const handler = makeSiteApi();
    const response = await handler(probe());
    expect(response.status).toBe(401);
  });

  it("refuses a signed-in wallet that is not an operator", async () => {
    const handler = makeSiteApi();
    const response = await handler(probe(outsiderToken));
    expect(response.status).toBe(403);
  });

  it("lets an operator ask for a fresh probe", async () => {
    const near = "https://cloud-api.near.ai/v1/models";
    const phala = "https://inference.phala.com/v1/models";
    const requests: Array<{ url: string; init?: RequestInit }> = [];
    const handler = makeSiteApi({ NEAR_AI_API_KEY: "near-fixture", PHALA_AI_API_KEY: "phala-fixture" }, (input, init) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      requests.push({ url, init });
      return Promise.resolve(new Response(new ReadableStream<Uint8Array>(), { status: url === near ? 200 : 503 }));
    });
    const response = await handler(probe(operatorToken));
    const state = statusState(await response.json());
    const report = state?.tag === "Live" ? state.report : undefined;
    expect({
      status: response.status, recovery: report?.recovery,
      probes: report?.probes.map(({ provider, state }) => [provider, state]),
      providers: new Map(requests.map(({ url, init }) => [url, new Headers(init?.headers).get("authorization")])),
      scopedRequests: requests.every(({ init }) => init?.method === "GET" && init.cache === "no-store" &&
        init.redirect === "error" && init.signal?.aborted && !new Headers(init.headers).has("traceparent")),
    }).toEqual({
      status: 200, recovery: "Disabled",
      probes: [["near-ai", "Ok"], ["phala", "Down"], ["tinfoil", "Disabled"]],
      providers: new Map([[near, "Bearer near-fixture"], [phala, "Bearer phala-fixture"]]),
      scopedRequests: true,
    });
  });

  // spec/app/site/index.md, "The recovery worker owns its readiness"
  it("reports pending, successful and failed recovery scans through the status endpoint", async () => {
    const scope = Scope.makeUnsafe();
    cleanups.push(() => Effect.runPromise(Scope.close(scope, Exit.void)));
    const clock = await Effect.runPromise(Scope.provide(TestClock.make(), scope));
    await Effect.runPromise(clock.setTime(Date.now()));
    const rpc = "https://solana-rpc.test";
    const firstRpc = Promise.withResolvers<void>();
    let scans = 0;
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init);
      expect(request.url).toBe(rpc + "/");
      const { id, method } = await request.json() as { id: string; method: string };
      expect(method).toBe("getGenesisHash");
      scans += 1;
      if (scans === 1) await firstRpc.promise;
      if (scans === 2) return new Response(null, { status: 503 });
      return Response.json({ jsonrpc: "2.0", id, result: "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d" });
    });
    const handler = makeSiteApi({
      SOLANA_BILLING_CLUSTER: "mainnet",
      SOLANA_RPC_URL: rpc,
      SOLANA_TREASURY: operator,
    }, undefined, clock);
    const response = await handler(probe(operatorToken));
    const first = statusState(await response.json());
    expect(first).toMatchObject({ tag: "Live", report: { recovery: "Pending" } });
    firstRpc.resolve();
    const readStatus = async () => statusState(await (await handler(new Request("http://localhost/api/machines/site"))).json());
    await expect.poll(readStatus).toMatchObject({ tag: "Live", report: { recovery: "Ok" } });
    await Effect.runPromise(clock.adjust("15 seconds"));
    await expect.poll(readStatus).toMatchObject({ tag: "Live", report: { recovery: "Down" } });
    await Effect.runPromise(clock.adjust("15 seconds"));
    await expect.poll(readStatus).toMatchObject({ tag: "Live", report: { recovery: "Ok" } });
    expect(scans).toBe(3);
  });

  it("probes by itself in the background without anyone asking", async () => {
    const handler = makeSiteApi();
    const response = await handler(new Request("http://localhost/api/machines/site/stream"));
    if (!response.body) throw new Error("no stream");
    let received = "";
    const decoder = new TextDecoder();
    for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
      received += decoder.decode(chunk);
      if (received.includes('"tag":"Live"') || received.length > 100_000) break;
    }
    expect(received).toContain('"tag":"Live"');
  });
});

describe("site incident history", () => {
  // spec/app/site/index.md, "An incident opens once with a title and first update"
  it("keeps incident reads public and publication restricted to the Admin workspace", async () => {
    const handler = makeSiteApi();
    expect((await handler(new Request("http://localhost/api/machines/site-incidents"))).status).toBe(200);
    expect((await handler(incidentPost("/api/admin/incidents/open", { id: "incident-a", title: "Provider routing degraded", text: "Investigating elevated inference errors." }))).status).toBe(401);
    expect((await handler(incidentPost("/api/admin/incidents/open", { id: "incident-a", title: "Provider routing degraded", text: "Investigating elevated inference errors." }, outsiderToken))).status).toBe(403);
    expect((await handler(incidentPost("/api/admin/incidents/open", { id: "incident-a", title: "Provider routing degraded", text: "Investigating elevated inference errors." }, memberToken))).status).toBe(403);
    expect((await handler(incidentPost("/api/admin/incidents/open", { id: "incident-a", title: "Provider routing degraded", text: "Investigating elevated inference errors." }, supportToken))).status).toBe(403);
  });

  // spec/app/site/index.md, "An incident opens once with a title and first update"
  it("publishes a timestamp, status, and public text that survive a restart while health refreshes", async () => {
    const before = Date.now();
    const dir = makeSiteDirectory();
    const first = startSiteApi(dir, { NEAR_AI_API_KEY: "near-fixture" }, () => Promise.resolve(Response.json({ data: [] })));
    const handler = first.handler;
    const initialReport = statusState(await (await handler(probe(operatorToken))).json());
    expect(initialReport?.tag === "Live" && initialReport.report.probes.find((probe) => probe.provider === "near-ai")?.state).toBe("Ok");
    const opened = await handler(incidentPost("/api/admin/incidents/open", {
      id: "incident-a",
      title: "Provider routing degraded",
      text: "Investigating elevated inference errors.",
    }, operatorToken));
    expect(opened.status).toBe(200);
    const openedBody = await opened.json() as { state: unknown };
    const openedState = incidentState(openedBody.state);
    expect(openedState.incidents).toHaveLength(1);
    const incident = openedState.incidents.at(0);
    const opening = incident?.updates.at(0);
    if (!incident || !opening) throw new Error("missing opening incident update");
    expect(opening).toMatchObject({
      status: "Investigating",
      text: "Investigating elevated inference errors.",
    });
    expect(incident.startedAt).toBe(opening.at);
    expect(opening.at).toBeGreaterThanOrEqual(before);

    const duplicate = await handler(incidentPost("/api/admin/incidents/open", {
      id: "incident-a",
      title: "Provider routing degraded",
      text: "Investigating elevated inference errors.",
    }, operatorToken));
    expect(duplicate.status).toBe(409);

    await first.dispose();
    const restarted = startSiteApi(dir);
    const publicRead = incidentState(await (await restarted.handler(new Request("http://localhost/api/machines/site-incidents"))).json());
    expect(publicRead).toEqual(openedState);
    const newReport = statusState(await (await restarted.handler(probe(operatorToken))).json());
    expect(newReport?.tag === "Live" && newReport.report.probes.find((probe) => probe.provider === "near-ai")?.state).toBe("Disabled");
  });

  // spec/app/site/index.md, "Updates append in time order and a resolved incident stays closed"
  it("appends updates and closes a resolved incident", async () => {
    const handler = makeSiteApi();
    await handler(incidentPost("/api/admin/incidents/open", {
      id: "incident-a",
      title: "Provider routing degraded",
      text: "Investigating elevated inference errors.",
    }, operatorToken));
    const invalid = await handler(incidentPost("/api/admin/incidents/update", {
      id: "incident-a",
      status: "Degraded",
      text: "Routing recovered and errors stopped.",
    }, operatorToken));
    expect(invalid.status).toBe(400);

    const resolved = await handler(incidentPost("/api/admin/incidents/update", {
      id: "incident-a",
      status: "Resolved",
      text: "Routing recovered and errors stopped.",
    }, operatorToken));
    expect(resolved.status).toBe(200);
    const resolvedBody = await resolved.json() as { state: unknown };
    const state = incidentState(resolvedBody.state);
    expect(state.incidents.at(0)?.updates.at(-1)).toMatchObject({
      status: "Resolved",
      text: "Routing recovered and errors stopped.",
    });

    const closed = await handler(incidentPost("/api/admin/incidents/update", {
      id: "incident-a",
      status: "Monitoring",
      text: "Still watching routing.",
    }, operatorToken));
    expect(closed.status).toBe(409);
    expect((await handler(incidentPost("/api/admin/incidents/update", {
      id: "missing",
      status: "Resolved",
      text: "Routing recovered and errors stopped.",
    }, operatorToken))).status).toBe(409);
  });
});
