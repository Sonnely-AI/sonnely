// spec/app/session.md, "Story: Sign in with a wallet"; spec/app/billing/deposits.md, "Story: Open a payment intent"; spec/app/gateway/requests.md, "Story: Serve a metered completion"; spec/app/usage.md, "Story: Meter a request"
import { apiErrorMediaType } from "../src/api-error-format.ts";
import { Layer, Scheduler } from "effect";
import { HttpRouter, HttpServer, HttpServerResponse } from "effect/http";
import { afterEach, describe, expect, it } from "vitest";
import { ratelimitApi } from "../src/api/ratelimit.vibe";
import * as Session from "../gen/app__session.effect.vibe";
import * as WorkspaceKeys from "../gen/app__keys.effect.vibe";
import { bearerTokenHash } from "../src/api/credentials.ts";
import { sessionDigest } from "../src/api/session/signin.ts";

const cleanups: Array<() => void | Promise<void>> = [];
const walletA = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";
const walletB = "DjVE6JNiYq52M37YLBjLvDSMaVG9eRQFRkPRCPwdJnn";
const tokenA = "rate-limit-session-a";
const tokenB = "rate-limit-session-b";
const keyTokenA = "rate-limit-key-a";
const keyTokenB = "rate-limit-key-b";
const keyTokenC = "rate-limit-key-c";
const keyTokenRevoked = "rate-limit-key-revoked";
const keyTokenOtherWallet = "rate-limit-key-other-wallet";

function workspaceKey(id: string, token: string, wallet: string, status: WorkspaceKeys.Key["status"] = "Active"): WorkspaceKeys.Key {
  return {
    id,
    label: id,
    prefix: "sonnely_live_" + id,
    hash: bearerTokenHash(token),
    wallet,
    project: "",
    scopes: ["inference", "batch"],
    cap: 0,
    dailyCap: 0,
    expiresAt: 0,
    status,
    createdAt: 1,
    lastUsedAt: 0,
    spent: 0,
    dayKey: "",
    daySpent: 0,
  };
}

function keysLayer() {
  return WorkspaceKeys.machine({
    keys: [
      workspaceKey("key-a", keyTokenA, walletA),
      workspaceKey("key-b", keyTokenB, walletA),
      workspaceKey("key-c", keyTokenC, walletA),
      workspaceKey("key-revoked", keyTokenRevoked, walletA, "Revoked"),
      workspaceKey("key-other-wallet", keyTokenOtherWallet, walletB),
    ],
    refundRefs: [],
  });
}

function sessionLayer() {
  const expiresAt = Date.now() + 60_000;
  return Session.machine({
    challenges: [],
    logins: [
      { digest: sessionDigest(tokenA), nonce: "nonce-a", wallet: walletA, createdAt: 1, expiresAt, state: "LoginActive" },
      { digest: sessionDigest(tokenB), nonce: "nonce-b", wallet: walletB, createdAt: 1, expiresAt, state: "LoginActive" },
    ],
  });
}

function makeApi() {
  const scheduler = Layer.succeed(Scheduler.Scheduler, new Scheduler.MixedScheduler("sync"));
  const ok = HttpServerResponse.json({ ok: true });
  const routes = Layer.mergeAll(
    ratelimitApi,
    sessionLayer(),
    keysLayer(),
    HttpRouter.add("POST", "/api/session/challenge", ok),
    HttpRouter.add("POST", "/api/session/verify", ok),
    HttpRouter.add("POST", "/api/billing/deposits", ok),
    HttpRouter.add("POST", "/api/billing/deposits/prepare", ok),
    HttpRouter.add("POST", "/api/billing/intents/quote", ok),
    HttpRouter.add("POST", "/api/machines/console", ok),
    HttpRouter.add("POST", "/api/session/referral", ok),
    HttpRouter.add("GET", "/api/machines/site", ok),
    HttpRouter.add("POST", "/api/sonnely/v1/chat/completions", ok),
    HttpRouter.add("POST", "/api/sonnely/v1/embeddings", ok),
    HttpRouter.add("POST", "/api/sonnely/v1/responses", ok),
    HttpRouter.add("POST", "/api/sonnely/v1/images/generations", ok),
    HttpRouter.add("GET", "/api/sonnely/v1/realtime", ok),
    HttpRouter.add("GET", "/api/sonnely/v1/key", ok),
    HttpRouter.add("POST", "/api/sonnely/batch", ok),
    HttpRouter.add("POST", "/api/sonnely/batch/chat", ok),
    HttpRouter.add("POST", "/api/console/chat/stream", ok),
    HttpRouter.add("POST", "/api/console/chat/reply", ok),
    HttpRouter.add("POST", "/api/console/playground/embeddings", ok),
    HttpRouter.add("GET", "/api/sonnely/usage-max", ok),
  );
  const appLayer = routes.pipe(
    Layer.provide(HttpServer.layerServices),
    Layer.provideMerge(scheduler),
  );
  const app = HttpRouter.toWebHandler(appLayer);
  cleanups.push(() => app.dispose());
  return app.handler;
}

function request(method: string, path: string, ip?: string, token?: string, bearer?: string) {
  const headers: Record<string, string> = {};
  if (ip != undefined) headers["x-forwarded-for"] = ip;
  if (token != undefined) headers.cookie = "sonnely_session=" + token;
  if (bearer != undefined) headers.authorization = "Bearer " + bearer;
  return new Request("http://localhost" + path, { method, headers });
}

function post(path: string, ip?: string, token?: string, bearer?: string) {
  return request("POST", path, ip, token, bearer);
}

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

describe("rate limiting", () => {
  it("allows ten challenge requests a minute and refuses the eleventh", async () => {
    const handler = makeApi();
    const ip = "203.0.113.7";
    for (let attempt = 0; attempt < 10; attempt++) {
      const response = await handler(post("/api/session/challenge", ip));
      if (response.status != 200) throw new Error("attempt " + attempt + " was throttled early: " + response.status);
    }
    const refused = await handler(post("/api/session/challenge", ip));
    const negotiatedRequest = post("/api/session/challenge", ip);
    negotiatedRequest.headers.set("accept", apiErrorMediaType);
    const negotiated = await handler(negotiatedRequest);
    const legacy: unknown = await refused.json();
    const normalized: unknown = await negotiated.json();
    expect({
      status: refused.status,
      legacy,
      normalizedStatus: negotiated.status,
      normalized,
      retryAfter: [refused.headers.get("retry-after"), negotiated.headers.get("retry-after")].every((value) => Number(value) > 0),
    }).toEqual({
      status: 429,
      legacy: { ok: false, error: "Too many requests." },
      normalizedStatus: 429,
      normalized: { error: { message: "Too many requests.", type: "rate_limit_error", param: null, code: null } },
      retryAfter: true,
    });
  });

  it("counts each ip and each bucket apart", async () => {
    const handler = makeApi();
    const ip = "203.0.113.8";
    for (let attempt = 0; attempt < 10; attempt++) await handler(post("/api/session/challenge", ip));
    const otherIp = await handler(post("/api/session/challenge", "203.0.113.9"));
    const otherBucket = await handler(post("/api/billing/deposits", ip));
    expect({ otherIp: otherIp.status, otherBucket: otherBucket.status }).toEqual({ otherIp: 200, otherBucket: 200 });
  });

  it("throttles deposit creation", async () => {
    const handler = makeApi();
    const ip = "203.0.113.10";
    for (let attempt = 0; attempt < 10; attempt++) await handler(post("/api/billing/deposits", ip));
    const refused = await handler(post("/api/billing/deposits/prepare", ip));
    expect(refused.status).toBe(429);
  });

  it("leaves reads and other paths alone", async () => {
    const handler = makeApi();
    const ip = "203.0.113.11";
    for (let attempt = 0; attempt < 12; attempt++) await handler(post("/api/session/challenge", ip));
    const read = await handler(new Request("http://localhost/api/machines/site", { headers: { "x-forwarded-for": ip } }));
    expect(read.status).toBe(200);
  });

  it("counts the last x-forwarded-for hop, so prepended spoofs share one budget", async () => {
    const handler = makeApi();
    const real = "198.51.100.7";
    for (let attempt = 0; attempt < 10; attempt++) {
      const response = await handler(post("/api/session/challenge", attempt % 2 == 0 ? "10.0.0.1, " + real : "10.0.0.2, " + real));
      if (response.status != 200) throw new Error("attempt " + attempt + " was throttled early: " + response.status);
    }
    const spoofed = await handler(post("/api/session/challenge", "10.0.0.3, " + real));
    const otherReal = await handler(post("/api/session/challenge", "10.0.0.3, 198.51.100.8"));
    expect({ spoofed: spoofed.status, otherReal: otherReal.status }).toEqual({ spoofed: 429, otherReal: 200 });
  });

  it("throttles session verification like the challenge", async () => {
    const handler = makeApi();
    const ip = "203.0.113.12";
    for (let attempt = 0; attempt < 10; attempt++) await handler(post("/api/session/verify", ip));
    const refused = await handler(post("/api/session/verify", ip));
    expect(refused.status).toBe(429);
  });

  it("throttles machine writes past their generous budget", async () => {
    const handler = makeApi();
    const ip = "203.0.113.13";
    for (let attempt = 0; attempt < 120; attempt++) {
      const response = await handler(post("/api/machines/console", ip));
      if (response.status != 200) throw new Error("attempt " + attempt + " was throttled early: " + response.status);
    }
    const refused = await handler(post("/api/machines/console", ip));
    const referral = await handler(post("/api/session/referral", ip));
    expect({ machine: refused.status, referral: referral.status }).toEqual({ machine: 429, referral: 429 });
  });

  it("throttles intent quotes by wallet across source addresses", async () => {
    const handler = makeApi();
    for (let attempt = 0; attempt < 30; attempt++) {
      const response = await handler(post("/api/billing/intents/quote", attempt % 2 == 0 ? "203.0.113.20" : "203.0.113.21", tokenA));
      if (response.status != 200) throw new Error("attempt " + attempt + " was throttled early: " + response.status);
    }
    const sameWallet = await handler(post("/api/billing/intents/quote", "203.0.113.22", tokenA));
    const otherWallet = await handler(post("/api/billing/intents/quote", "203.0.113.20", tokenB));
    expect({ sameWallet: sameWallet.status, otherWallet: otherWallet.status }).toEqual({ sameWallet: 429, otherWallet: 200 });
  });

  it("uses the source address for intent quotes without a session", async () => {
    const handler = makeApi();
    const ip = "203.0.113.23";
    for (let attempt = 0; attempt < 30; attempt++) await handler(post("/api/billing/intents/quote", ip));
    const sameIp = await handler(post("/api/billing/intents/quote", ip));
    const otherIp = await handler(post("/api/billing/intents/quote", "203.0.113.24"));
    expect({ sameIp: sameIp.status, otherIp: otherIp.status }).toEqual({ sameIp: 429, otherIp: 200 });
  });

  it("throttles metered inference by bearer key across source addresses", async () => {
    const handler = makeApi();
    for (let attempt = 0; attempt < 30; attempt++) {
      const response = await handler(post("/api/sonnely/v1/chat/completions", attempt % 2 == 0 ? "203.0.113.30" : "203.0.113.31", undefined, keyTokenA));
      if (response.status != 200) throw new Error("attempt " + attempt + " was throttled early: " + response.status);
    }
    const refused = await handler(post("/api/sonnely/v1/chat/completions", "203.0.113.32", undefined, keyTokenA));
    const otherKey = await handler(post("/api/sonnely/v1/chat/completions", "203.0.113.32", undefined, keyTokenB));
    const body = await refused.json() as { error?: { message?: string; type?: string } };
    expect({
      status: refused.status,
      retryAfter: refused.headers.get("retry-after") != null,
      body,
      otherKey: otherKey.status,
    }).toEqual({
      status: 429,
      retryAfter: true,
      body: { error: { message: "Too many requests.", type: "rate_limit_error", param: null, code: null } },
      otherKey: 200,
    });
  });

  it("throttles metered inference by owning wallet across keys", async () => {
    const handler = makeApi();
    const ip = "203.0.113.33";
    for (let attempt = 0; attempt < 20; attempt++) {
      await handler(post("/api/sonnely/v1/chat/completions", ip, undefined, keyTokenA));
      await handler(post("/api/sonnely/v1/chat/completions", ip, undefined, keyTokenB));
      await handler(post("/api/sonnely/v1/chat/completions", ip, undefined, keyTokenC));
    }
    const sameWallet = await handler(post("/api/sonnely/v1/chat/completions", ip, undefined, keyTokenA));
    const otherWallet = await handler(post("/api/sonnely/v1/chat/completions", ip, undefined, keyTokenOtherWallet));
    expect({ sameWallet: sameWallet.status, otherWallet: otherWallet.status }).toEqual({ sameWallet: 429, otherWallet: 200 });
  });

  it("shares one weighted inference budget across endpoint cost classes", async () => {
    const handler = makeApi();
    const ip = "203.0.113.34";
    for (let attempt = 0; attempt < 15; attempt++) {
      const response = await handler(post("/api/sonnely/v1/images/generations", ip, undefined, keyTokenA));
      if (response.status != 200) throw new Error("attempt " + attempt + " was throttled early: " + response.status);
    }
    const refused = await handler(post("/api/sonnely/v1/embeddings", ip, undefined, keyTokenA));
    const exportRead = await handler(request("GET", "/api/sonnely/usage-max", ip, tokenA));
    expect({ inference: refused.status, exportRead: exportRead.status }).toEqual({ inference: 429, exportRead: 200 });
  });

  it("throttles console streaming and replies in the same wallet inference budget", async () => {
    const handler = makeApi();
    const ip = "203.0.113.35";
    for (let attempt = 0; attempt < 60; attempt++) {
      const response = await handler(post("/api/console/chat/stream", ip, tokenA));
      if (response.status != 200) throw new Error("attempt " + attempt + " was throttled early: " + response.status);
    }
    const reply = await handler(post("/api/console/chat/reply", ip, tokenA));
    const otherWallet = await handler(post("/api/console/chat/stream", ip, tokenB));
    expect({ reply: reply.status, otherWallet: otherWallet.status }).toEqual({ reply: 429, otherWallet: 200 });
  });

  it("keeps batch control separate from metered batch inference", async () => {
    const handler = makeApi();
    const ip = "203.0.113.36";
    const bearer = keyTokenA;
    for (let attempt = 0; attempt < 30; attempt++) await handler(post("/api/sonnely/batch", ip, undefined, bearer));
    const control = await handler(post("/api/sonnely/batch", ip, undefined, bearer));
    const inference = await handler(post("/api/sonnely/batch/chat", ip, undefined, bearer));
    expect({ control: control.status, inference: inference.status }).toEqual({ control: 429, inference: 200 });
  });

  it("does not spend quota on a weighted request that does not fit", async () => {
    const handler = makeApi();
    const ip = "203.0.113.38";
    for (let attempt = 0; attempt < 29; attempt++) await handler(post("/api/sonnely/v1/chat/completions", ip, undefined, keyTokenA));
    const image = await handler(post("/api/sonnely/v1/images/generations", ip, undefined, keyTokenA));
    const embedding = await handler(post("/api/sonnely/v1/embeddings", ip, undefined, keyTokenA));
    expect({ image: image.status, embedding: embedding.status }).toEqual({ image: 429, embedding: 200 });
  });

  it("charges Responses requests as non-streaming inference", async () => {
    const handler = makeApi();
    const ip = "203.0.113.39";
    for (let attempt = 0; attempt < 60; attempt++) {
      const response = await handler(post("/api/sonnely/v1/responses", ip, undefined, keyTokenA));
      if (response.status != 200) throw new Error("attempt " + attempt + " was throttled early: " + response.status);
    }
    const refused = await handler(post("/api/sonnely/v1/responses", ip, undefined, keyTokenA));
    expect(refused.status).toBe(429);
  });

  it("throttles revoked keys by key without spending wallet quota", async () => {
    const handler = makeApi();
    const ip = "203.0.113.40";
    for (let attempt = 0; attempt < 120; attempt++) await handler(request("GET", "/api/sonnely/v1/key", ip, undefined, keyTokenRevoked));
    const revokedKey = await handler(request("GET", "/api/sonnely/v1/key", ip, undefined, keyTokenRevoked));
    const activeKey = await handler(request("GET", "/api/sonnely/v1/key", ip, undefined, keyTokenA));
    expect({ revokedKey: revokedKey.status, activeKey: activeKey.status }).toEqual({ revokedKey: 429, activeKey: 200 });
  });

  it("throttles usage exports in their own wallet budget", async () => {
    const handler = makeApi();
    const ip = "203.0.113.37";
    for (let attempt = 0; attempt < 12; attempt++) await handler(request("GET", "/api/sonnely/usage-max", ip, tokenA));
    const refused = await handler(request("GET", "/api/sonnely/usage-max", ip, tokenA));
    const inference = await handler(post("/api/console/chat/reply", ip, tokenA));
    const otherWallet = await handler(request("GET", "/api/sonnely/usage-max", ip, tokenB));
    expect({ refused: refused.status, inference: inference.status, otherWallet: otherWallet.status }).toEqual({ refused: 429, inference: 200, otherWallet: 200 });
  });
});
