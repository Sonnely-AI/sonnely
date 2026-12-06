import { apiErrorMediaType } from "../src/api-error-format.ts";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createSignableMessage, generateKeyPairSigner, getOffchainMessageV1Encoder } from "@solana/kit";
import { Clock, ConfigProvider, Effect, Exit, Layer, Scheduler, Schema, Scope } from "effect";
import { TestClock } from "effect/testing";
import { HttpRouter, HttpServer } from "effect/http";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as Session from "../gen/app__session.effect.vibe";
import * as Admin from "../gen/app__admin.effect.vibe";
import * as Crm from "../gen/app__admin__crm.effect.vibe";
import * as Ledger from "../gen/app__billing__ledger.effect.vibe";
import * as Reconciliation from "../gen/app__billing.effect.vibe";
import * as Deposits from "../gen/app__billing__deposits.effect.vibe";
import * as Teams from "../gen/app__teams.effect.vibe";
import * as Support from "../gen/app__support.effect.vibe";
import * as Requests from "../gen/app__gateway__requests.effect.vibe";
import * as Batch from "../gen/app__gateway__batch.effect.vibe";
import * as Referrals from "../gen/app__admin__referrals.effect.vibe";
import * as WorkspaceKeys from "../gen/app__keys.effect.vibe";
import * as Usage from "../gen/app__usage.effect.vibe";
import { adminApi } from "../src/api/admin.vibe";
import { billingApi } from "../src/api/billing.vibe";
import { providerReconciliationApi } from "../src/api/billing/reconciliation.vibe";
import { billingOperations, heldReviewApi, reviewLock } from "../src/api/billing/reviews.vibe";
import { keysApi } from "../src/api/keys.vibe";
import { teamsApi } from "../src/api/teams.vibe";
import { usageApi } from "../src/api/usage.vibe";
import { supportApi } from "../src/api/support.vibe";
import { gatewayApi } from "../src/api/gateway.vibe";
import { idempotentRef } from "../src/api/gateway/providers.ts";
import { chatReplayPrefix } from "../src/api/idempotency-format.ts";
import { sessionApi } from "../src/api/session.vibe";
import { fleetMachineApi } from "../src/machines.vibe";
import { fleetLive } from "../src/fleet.vibe";
import { sessionDigest } from "../src/api/session/signin.ts";
import { store } from "../src/serve.vibe";

const decodeHeldQueue = Schema.decodeUnknownSync(Schema.Struct({
  held: Schema.Array(Schema.Struct({ id: Schema.String })),
  recent: Schema.Array(Schema.Struct({
    usage: Schema.String,
    charged: Schema.Number,
    evidence: Schema.String,
    admin: Schema.String,
  })),
}));
const decodeCostRequest = Schema.decodeUnknownSync(Schema.Struct({
  requestIds: Schema.Array(Schema.String),
}));

const spend = Schema.Struct({ spent: Schema.Number });
const decodeKeySpend = Schema.decodeUnknownSync(Schema.Struct({ keys: Schema.Array(spend) }));
const decodeProjectSpend = Schema.decodeUnknownSync(Schema.Struct({
  teams: Schema.Array(Schema.Struct({ projects: Schema.Array(spend) })),
}));

const decodeAdminOverview = Schema.decodeUnknownSync(Schema.Struct({
  keys: Schema.Struct({ keys: Schema.Array(Schema.Struct({ id: Schema.String })) }),
  billing: Schema.Struct({ entries: Schema.Array(Schema.Struct({ wallet: Schema.String })) }),
  support: Schema.Struct({ tickets: Schema.Array(Schema.Struct({ id: Schema.String })) }),
  registry: Schema.Struct({ ops: Schema.Struct({ roster: Schema.Array(Schema.Struct({ role: Schema.String })) }) }),
  deposits: Schema.Struct({ intents: Schema.Array(Schema.Struct({ reference: Schema.String })) }),
}));
const decodeSessionTag = Schema.decodeUnknownSync(Schema.Struct({
  tag: Schema.Literals(["SignedOut", "SignedIn"]),
}));

const walletA = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";
const walletB = "DjVE6JNiYq52M37YLBjLvDSMaVG9eRQFRkPRCPwdJnn";
const walletOp = "4vMsoUT2BWatFweudnQM1xedRLKEJgM8v4z2o2o9c2d";
const walletAdm = "5vMsoUT2BWatFweudnQM1xedRLKEJgM8v4z2o2o9c2e";
const walletFin = "6vMsoUT2BWatFweudnQM1xedRLKEJgM8v4z2o2o9c2f";
const tokenA = "row-security-session-a";
const tokenAOther = "row-security-session-a-other";
const tokenB = "row-security-session-b";
const tokenOp = "row-security-session-op";
const tokenAdm = "row-security-session-adm";
const tokenAdmOld = "row-security-session-adm-old";
const tokenFin = "row-security-session-fin";
const apiTokenA = "row-security-api-key-a";
const apiTokenB = "row-security-api-key-b";
const cleanups: Array<() => void | Promise<void>> = [];

function apiKey(id: string, token: string, wallet: string, scopes = ["inference", "batch"]) {
  return {
    id,
    label: id,
    prefix: "sonnely_live_" + id,
    hash: createHash("sha256").update(token).digest("hex"),
    wallet,
    project: "",
    scopes,
    cap: 0,
    dailyCap: 0,
    expiresAt: 0,
    status: "Active",
    createdAt: 1,
    lastUsedAt: 0,
    spent: 0,
    dayKey: "",
    daySpent: 0,
  };
}

function usageRow(id: string, wallet: string, project: string): Usage.Row {
  return {
    id,
    time: 1,
    keyName: "project key",
    keyId: "key-project",
    project,
    wallet,
    model: "model-a",
    provider: "NearAI",
    input: 10,
    output: 5,
    cached: 0,
    cost: 100,
    providerMs: 20,
    status: "Complete",
  };
}

function writeSessions(dir: string, aExpiresIn = 60_000) {
  const now = Date.now();
  writeFileSync(join(dir, "session"), JSON.stringify({
    challenges: [],
    logins: [
      { digest: sessionDigest(tokenA), nonce: "nonce", wallet: walletA, createdAt: 1, expiresAt: Date.now() + aExpiresIn, state: "LoginActive" },
      { digest: sessionDigest(tokenAOther), nonce: "nonce-other", wallet: walletA, createdAt: now, expiresAt: now + 60_000, state: "LoginActive" },
      { digest: sessionDigest(tokenB), nonce: "nonce", wallet: walletB, createdAt: 1, expiresAt: Date.now() + 60_000, state: "LoginActive" },
      { digest: sessionDigest(tokenOp), nonce: "nonce", wallet: walletOp, createdAt: 1, expiresAt: Date.now() + 60_000, state: "LoginActive" },
      { digest: sessionDigest(tokenAdm), nonce: "nonce", wallet: walletAdm, createdAt: now, expiresAt: now + 60_000, state: "LoginActive" },
      { digest: sessionDigest(tokenAdmOld), nonce: "nonce-old", wallet: walletAdm, createdAt: now - 601_000, expiresAt: now + 60_000, state: "LoginActive" },
      { digest: sessionDigest(tokenFin), nonce: "nonce", wallet: walletFin, createdAt: 1, expiresAt: Date.now() + 60_000, state: "LoginActive" },
    ],
  }));
  writeFileSync(join(dir, "admin"), JSON.stringify({
    ops: {
      roster: [
        { wallet: walletOp, role: "Support" },
        { wallet: walletAdm, role: "Admin" },
        { wallet: walletFin, role: "Finance" },
      ],
    },
    records: [],
    audit: [],
  }));
}

function seed(dir: string, finalizedDeposit = false) {
  writeFileSync(join(dir, "billing-ledger"), JSON.stringify({
    balance: 4900,
    entries: [
      { wallet: walletA, kind: "Credit", detail: "deposit-a", amount: 5000 },
      { wallet: walletA, kind: "Reserve", detail: "run-a", amount: 100 },
    ],
  }));
  writeFileSync(join(dir, "billing-deposits"), JSON.stringify({
    intents: [
      { reference: "ref-a", wallet: walletA, asset: "USDC", amount: 5, atomic: 5_000_000, createdAt: 1, expiresAt: 2, status: { tag: "Pending" } },
      ...(finalizedDeposit ? [{ reference: "ref-funded", wallet: walletA, asset: "USDC", amount: 5, atomic: 5_000_000, createdAt: 1, expiresAt: 2, status: { tag: "Finalized", signature: "signed" } }] : []),
    ],
  }));
  writeFileSync(join(dir, "teams"), JSON.stringify({
    releaseRefs: [],
    teams: [{
      id: "team-a",
      name: "A's team",
      members: [{ wallet: walletA, role: "Owner" }],
      invites: [],
      projects: [{ id: "proj-a", name: "A project", budget: 10000, spent: 0, archived: false }],
    }],
  }));
  writeFileSync(join(dir, "support"), JSON.stringify({
    tickets: [{
      id: "ticket-a", email: "a@x.com", topic: "billing", message: "help", state: "Open", openedAt: 1, updatedAt: 1,
      assignedTo: "", wallet: walletA,
      replies: [
        { author: "Staff", authorWallet: "op", visibility: "Internal", body: "internal note", time: 1 },
        { author: "Staff", authorWallet: "op", visibility: "Public", body: "public reply", time: 2 },
      ],
    }],
  }));
  writeFileSync(join(dir, encodeURIComponent("console__chat:" + walletA)), JSON.stringify({
    threads: [{ id: "thread-a", model: "m", messages: [{ role: "User", content: "secret prompt", model: "m" }] }],
    active: "thread-a",
    model: "m",
  }));
  writeFileSync(join(dir, "workspace-keys"), JSON.stringify({
    keys: [apiKey("key-a", apiTokenA, walletA), apiKey("key-b", apiTokenB, walletB)],
    refundRefs: [],
  }));
}

function makeAppWithDir(finalizedDeposit = false, usageRows: Usage.Row[] = [], aExpiresIn?: number, providerBillingKey?: string) {
  const dir = mkdtempSync(join(process.cwd(), ".tmp-row-security-"));
  cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
  writeSessions(dir, aExpiresIn);
  seed(dir, finalizedDeposit);
  writeFileSync(join(dir, "usage"), JSON.stringify({ rows: usageRows }));
  if (finalizedDeposit) {
    writeFileSync(join(dir, "admin-referrals"), JSON.stringify({
      codes: [{ code: "code-a", owner: walletB }],
      signups: [{ wallet: walletA, code: "code-a", stage: "SignedUp", joined: 1 }],
    }));
  }
  return { ...openRowSecurityApp(dir, providerBillingKey), dir };
}

function openRowSecurityApp(dir: string, providerBillingKey?: string, clock?: Clock.Clock) {
  const scheduler = Layer.succeed(Scheduler.Scheduler, new Scheduler.MixedScheduler("sync"));
  const apis = Layer.mergeAll(
    adminApi,
    billingApi,
    providerReconciliationApi,
    heldReviewApi,
    keysApi,
    teamsApi,
    usageApi,
    supportApi,
    gatewayApi,
    sessionApi,
    fleetMachineApi("console__chat", { events: ["newChat", "send"] }),
  );
  const state = Layer.provideMerge(
    Layer.mergeAll(
      Ledger.stored("billing-ledger"),
      Deposits.stored("billing-deposits"),
      Teams.stored("teams"),
      Support.stored("support"),
      Session.stored("session"),
      billingOperations,
      reviewLock,
      Requests.stored("gateway-requests"),
      WorkspaceKeys.stored("workspace-keys"),
      Usage.stored("usage"),
      Admin.stored("admin"),
      Crm.stored("admin-crm"),
      Referrals.stored("admin-referrals"),
      fleetLive,
    ),
    store(dir),
  );
  const appLayer = Layer.provideMerge(apis, state).pipe(
    Layer.provide(HttpServer.layerServices),
    Layer.provideMerge(scheduler),
    Layer.provideMerge(clock === undefined ? Layer.empty : Layer.succeed(Clock.Clock, clock)),
    Layer.provideMerge(ConfigProvider.layer(ConfigProvider.fromEnvRecord({ ...process.env,
      ...(providerBillingKey === undefined ? {} : { NEAR_AI_API_KEY: providerBillingKey }),
    }))),
  );
  const app = HttpRouter.toWebHandler(appLayer);
  cleanups.push(() => app.dispose());
  return app;
}

function makeApp() {
  return makeAppWithDir().handler;
}

function get(handler: (request: Request) => Promise<Response>, path: string, token?: string) {
  return handler(new Request("http://localhost" + path, token ? { headers: { cookie: "sonnely_session=" + token } } : {}));
}

type RequestHandler = (request: Request) => Promise<Response>;

function issuedCookie(response: Response, name: string) {
  const cookie = response.headers.getSetCookie().find((value) => value.startsWith(name + "="));
  if (!cookie) throw new Error("Missing cookie " + name);
  return cookie.split(";")[0] ?? "";
}

function expiredReferral(response: Response) {
  return response.headers.getSetCookie().some((cookie) => /^sonnely_referral= *;/.test(cookie));
}

function postRevokeSession(handler: RequestHandler, body: unknown, token: string, origin = "http://localhost") {
  return handler(new Request("http://localhost/api/session/revoke", {
    method: "POST",
    headers: { origin, "content-type": "application/json", cookie: "sonnely_session=" + token },
    body: JSON.stringify(body),
  }));
}

function postReferral(handler: RequestHandler, body: unknown, cookie: string, origin = "http://localhost") {
  return handler(new Request("http://localhost/api/session/referral", {
    method: "POST",
    headers: { origin, "content-type": "application/json", cookie },
    body: JSON.stringify(body),
  }));
}

async function verifyNewSession(handler: RequestHandler, signer: Awaited<ReturnType<typeof generateKeyPairSigner>>, options: { cookies: string[]; offchain?: boolean }) {
  const headers = { origin: "http://localhost", "content-type": "application/json" };
  const challenge = await handler(new Request("http://localhost/api/session/challenge", {
    method: "POST",
    headers,
    body: JSON.stringify({ wallet: signer.address }),
  }));
  const { message } = Schema.decodeUnknownSync(Schema.Struct({ message: Schema.String }))(await challenge.json());
  const signedMessage = options.offchain
    ? new Uint8Array(getOffchainMessageV1Encoder().encode({ version: 1, requiredSignatories: [{ address: signer.address }], content: message }))
    : new TextEncoder().encode(message);
  const [signed] = await signer.signMessages([createSignableMessage(signedMessage)]);
  const signature = signed[signer.address];
  if (!signature) throw new Error("Test signer did not sign the challenge");
  return handler(new Request("http://localhost/api/session/verify", {
    method: "POST",
    headers: { ...headers, cookie: [issuedCookie(challenge, "sonnely_challenge"), ...options.cookies].join("; ") },
    body: JSON.stringify({
      wallet: signer.address,
      signature: Array.from(signature),
      ...(options.offchain ? {
        signedMessage: Array.from(signedMessage),
        signedMessageFormat: { kind: "offchainMessage", messageVersion: 1 },
      } : {}),
    }),
  }));
}

function storedReferrals(dir: string) {
  const state = Referrals.parseState(JSON.parse(readFileSync(join(dir, "admin-referrals"), "utf8")));
  if (!state) throw new Error("Stored referrals are not a machine state");
  return state.signups;
}

const jobA = "123e4567-e89b-42d3-a456-426614174000";
const jobB = "123e4567-e89b-42d3-a456-426614174001";

function batchRead(handler: (request: Request) => Promise<Response>, token: string) {
  return handler(new Request("http://localhost/api/sonnely/batch", { headers: { authorization: "Bearer " + token } }));
}

function batchWrite(handler: (request: Request) => Promise<Response>, method: string, path: string, token: string, body?: unknown) {
  return handler(new Request("http://localhost" + path, {
    method,
    headers: { "content-type": "application/json", authorization: "Bearer " + token },
    body: body === undefined ? undefined : JSON.stringify(body),
  }));
}

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

describe("row-level access", () => {
  function acceptTerms(handler: RequestHandler, token: string) {
    return postMachine(handler, "admin-crm", {
      type: "saveProfile", wallet: "", name: "", username: "", joined: 1, onboarding: "later",
      termsVersion: Crm.termsVersion, termsAcceptedAt: 1, inviter: "", now: 1,
    }, token);
  }

  it('replays a completed authorized inference after restart and rejects mismatched or revoked retries (spec/app/gateway/requests.md, "Story: Serve a metered completion")', async () => {
    const providerStarted = Promise.withResolvers<void>();
    const releaseProvider = Promise.withResolvers<void>();
    let deliveries = 0;
    vi.stubGlobal("fetch", async () => {
      deliveries += 1;
      providerStarted.resolve();
      await releaseProvider.promise;
      return Response.json({
        id: "chatcmpl-replayed",
        object: "chat.completion",
        created: 1,
        model: "deepseek-ai/DeepSeek-V4.1-Flash-1017",
        choices: [{ index: 0, message: { role: "assistant", content: "retained completion" }, finish_reason: "stop" }],
        usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
      });
    });
    try {
      const first = makeAppWithDir(false, [], undefined, "replay-provider-fixture");
      const model = "deepseek-ai/DeepSeek-V4.1-Flash-1017";
      const body = { model, messages: [{ role: "user", content: "hello" }] };
      const submit = (handler: RequestHandler, input: unknown = body, receipt?: string) => handler(new Request("http://localhost/api/sonnely/v1/chat/completions", {
        method: "POST",
        headers: {
          authorization: "Bearer " + apiTokenA,
          "content-type": "application/json",
          "idempotency-key": "completion-request-once",
          ...(receipt === undefined ? {} : { "x-sonnely-receipt": receipt }),
        },
        body: JSON.stringify(input),
      }));
      expect((await submit(first.handler)).status).toBe(403);
      expect((await acceptTerms(first.handler, tokenA)).status).toBe(200);
      const oversized = await submit(first.handler, { ...body, messages: [{ role: "user", content: "x".repeat(300_000) }] });
      expect([oversized.status, deliveries]).toEqual([413, 0]);
      const pending = submit(first.handler);
      try {
        await providerStarted.promise;
        const running = await submit(first.handler);
        expect([running.status, running.headers.get("idempotency-status"), running.headers.get("retry-after")]).toEqual([409, "running", "1"]);
      } finally {
        releaseProvider.resolve();
      }
      const original = await pending;
      const reference = original.headers.get("x-sonnely-request-id");
      const originalBytes = await original.text();
      expect(original.status).toBe(200);
      expect(originalBytes).toContain("retained completion");
      await first.dispose();

      const restarted = openRowSecurityApp(first.dir, "replay-provider-fixture");
      const replayed = await submit(restarted.handler, { messages: body.messages, model });
      const conflict = await submit(restarted.handler, body, "v1");
      expect([replayed.status, replayed.headers.get("idempotency-replayed"), replayed.headers.get("x-sonnely-request-id"), await replayed.text()]).toEqual([200, "true", reference, originalBytes]);
      expect(conflict.status).toBe(409);
      const revoke = await postMachine(restarted.handler, "workspace-keys", { type: "revoke", id: "key-a" }, tokenA);
      expect(revoke.status).toBe(200);
      const refused = await submit(restarted.handler);
      expect([refused.status, refused.headers.get("idempotency-replayed"), deliveries]).toEqual([401, null, 1]);
    } finally {
      releaseProvider.resolve();
      vi.unstubAllGlobals();
    }
  });

  it('retries a budget denial, replays a settled stream, and keeps an incomplete stream closed (spec/app/gateway/requests.md, "Story: Serve a metered completion")', async () => {
    let deliveries = 0;
    let streamIsComplete = true;
    vi.stubGlobal("fetch", () => {
      deliveries += 1;
      const content = 'data: {"id":"replay-stream","object":"chat.completion.chunk","created":1,"choices":[{"index":0,"delta":{"content":"stream text"},"finish_reason":null}]}\n\n';
      const last = 'data: {"id":"replay-stream","object":"chat.completion.chunk","created":1,"choices":[],"usage":{"prompt_tokens":3,"completion_tokens":2,"total_tokens":5}}\n\ndata: [DONE]\n\n';
      return Promise.resolve(new Response(content + (streamIsComplete ? last : ""), {
        headers: { "content-type": "text/event-stream" },
      }));
    });
    try {
      const first = makeAppWithDir(false, [], undefined, "replay-provider-fixture");
      const submit = (handler: RequestHandler, key: string) => handler(new Request("http://localhost/api/sonnely/v1/chat/completions", {
        method: "POST",
        headers: { authorization: "Bearer " + apiTokenB, "content-type": "application/json", "idempotency-key": key },
        body: JSON.stringify({
          model: "deepseek-ai/DeepSeek-V4.1-Flash-1017",
          messages: [{ role: "user", content: "hello" }],
          stream: true,
        }),
      }));
      expect((await acceptTerms(first.handler, tokenB)).status).toBe(200);
      const referenceKey = "retry-before-reservation";
      expect([(await submit(first.handler, referenceKey)).status, deliveries]).toEqual([402, 0]);
      await first.dispose();

      const ledgerFile = join(first.dir, "billing-ledger");
      const stored = await Effect.runPromise(Ledger.decodeState(JSON.parse(readFileSync(ledgerFile, "utf8"))));
      writeFileSync(ledgerFile, JSON.stringify(Ledger.credit(stored, walletB, "second-wallet-deposit", 5_000)));
      const stranded = idempotentRef(walletB, "key-b", referenceKey);
      const submitted = idempotentRef(walletB, "key-b", "already-submitted-without-reply");
      const model = "deepseek-ai/DeepSeek-V4.1-Flash-1017";
      const now = Date.now();
      const day = new Date(now).toISOString().slice(0, 10);
      const seedMetering = (state: Reconciliation.ProviderReconciliation, reference: string) =>
        Reconciliation.recordMetering(state, reference, walletB, "key-b", "key-b", "", "ChatCompletions", model, "NearAI", true, 5, day, now);
      const active = seedMetering(seedMetering(Reconciliation.initial, stranded), submitted);
      const submittedState = Reconciliation.markMetering(active, submitted, "MeteringProviderSubmitted");
      writeFileSync(join(first.dir, "billing-provider-reconciliation"), JSON.stringify(submittedState));
      const clockScope = Scope.makeUnsafe();
      cleanups.push(() => Effect.runPromise(Scope.close(clockScope, Exit.void)));
      const clock = await Effect.runPromise(Scope.provide(TestClock.make(), clockScope));
      await Effect.runPromise(clock.setTime(now));
      const restarted = openRowSecurityApp(first.dir, "replay-provider-fixture", clock);
      const closed = await submit(restarted.handler, "already-submitted-without-reply");
      expect([closed.status, closed.headers.get("idempotency-status"), deliveries]).toEqual([503, "interrupted", 0]);
      const success = await submit(restarted.handler, referenceKey);
      const firstStream = await success.text();
      expect(success.status).toBe(200);
      expect(firstStream).toContain("data: [DONE]");
      const repeated = await submit(restarted.handler, referenceKey);
      expect([repeated.status, repeated.headers.get("idempotency-replayed"), repeated.headers.get("content-type"), await repeated.text(), deliveries]).toEqual([
        200, "true", success.headers.get("content-type"), firstStream, 1,
      ]);

      streamIsComplete = false;
      const interrupted = await submit(restarted.handler, "closed-without-terminal-usage");
      expect(await interrupted.text()).not.toContain("data: [DONE]");
      const refused = await submit(restarted.handler, "closed-without-terminal-usage");
      expect([refused.status, refused.headers.get("idempotency-status"), deliveries]).toEqual([503, "interrupted", 2]);

      const replayFile = join(first.dir, encodeURIComponent(chatReplayPrefix + stranded));
      expect(existsSync(replayFile)).toBe(true);
      await Effect.runPromise(clock.adjust("24 hours"));
      const expired = await submit(restarted.handler, referenceKey);
      expect([expired.status, expired.headers.get("idempotency-status"), deliveries]).toEqual([503, "interrupted", 2]);
      await Effect.runPromise(clock.adjust("1 hour"));
      await expect.poll(() => existsSync(replayFile)).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  // spec/app/billing/ledger.md, "The ledger is a balance over an append-only entry log"
  it("projects only the requesting wallet's ledger entries with their own balance", async () => {
    const handler = makeApp();
    const a = await (await get(handler, "/api/machines/billing-ledger", tokenA)).json() as { balance: number; entries: unknown[] };
    const b = await (await get(handler, "/api/machines/billing-ledger", tokenB)).json() as { balance: number; entries: unknown[] };
    const anon = await get(handler, "/api/machines/billing-ledger");
    expect({ aBalance: a.balance, aEntries: a.entries.length, bBalance: b.balance, bEntries: b.entries.length, anonStatus: anon.status }).toEqual({
      aBalance: 4900, aEntries: 2, bBalance: 0, bEntries: 0, anonStatus: 401,
    });
  });

  // spec/app/billing/deposits.md, "An intent binds a transfer to the credit it buys"
  it("projects only the requesting wallet's deposit intents", async () => {
    const handler = makeApp();
    const a = await (await get(handler, "/api/machines/billing-deposits", tokenA)).json() as { intents: unknown[] };
    const b = await (await get(handler, "/api/machines/billing-deposits", tokenB)).json() as { intents: unknown[] };
    expect({ a: a.intents.length, b: b.intents.length }).toEqual({ a: 1, b: 0 });
  });


  it('reviewing an unreported captured charge refunds its wallet, key and project exactly once (spec/app/usage.md, "Story: Resolve held credit")', async () => {
    const { handler, dir } = makeAppWithDir();
    const reviewId = "held-charge";
    const youngId = "run-a";
    const held = 80;
    const time = Date.now();
    const day = new Date(time).toISOString().slice(0, 10);
    const customerUsage = { ...usageRow("held-fixture", walletA, "proj-a"), keyId: "key-a", time };
    writeFileSync(join(dir, "usage"), JSON.stringify({ rows: [
      { ...customerUsage, id: reviewId, cost: held, status: "Unreported" },
      { ...customerUsage, id: youngId, cost: 100, status: "Pending", input: 0, output: 0, cached: -1, providerMs: -1 },
    ] }));
    writeFileSync(join(dir, "billing-ledger"), JSON.stringify({ balance: 4820, entries: [
      { wallet: walletA, kind: "Credit", detail: "deposit-a", amount: 5000 },
      { wallet: walletA, kind: "Reserve", detail: youngId, amount: 100 },
      { wallet: walletA, kind: "Reserve", detail: reviewId, amount: 100 },
      { wallet: walletA, kind: "Release", detail: reviewId, amount: 100 },
      { wallet: walletA, kind: "Charge", detail: reviewId, amount: held },
    ] }));
    writeFileSync(join(dir, "workspace-keys"), JSON.stringify({
      keys: [{ ...apiKey("key-a", apiTokenA, walletA), project: "proj-a", lastUsedAt: time, spent: held, dayKey: day, daySpent: held }],
      refundRefs: [reviewId],
    }));
    writeFileSync(join(dir, "teams"), JSON.stringify({ releaseRefs: [reviewId], teams: [{
      id: "team-a", name: "A team", members: [{ wallet: walletA, role: "Owner" }], invites: [],
      projects: [{ id: "proj-a", name: "A project", budget: 10000, spent: held, archived: false }],
    }] }));
    const path = "/api/admin/held-credit";
    const evidence = "Verified against the provider receipt";
    const decide = (token: string, id = reviewId, charged = 35) => handler(new Request("http://localhost" + path, {
      method: "POST", headers: { "content-type": "application/json", cookie: "sonnely_session=" + token },
      body: JSON.stringify({ id, resolution: "settle", charged, evidence }),
    }));
    expect((await get(handler, path, tokenA)).status).toBe(403);
    const queued = decodeHeldQueue(await (await get(handler, path, tokenAdm)).json());
    expect(queued.held.map(row => row.id)).toEqual([reviewId]);
    expect((await decide(tokenAdmOld)).status).toBe(403);
    expect((await decide(tokenFin)).status).toBe(403);
    expect((await decide(tokenAdm, youngId)).status).toBe(409);
    expect((await decide(tokenAdm, reviewId, held + 1)).status).toBe(409);
    const repeated = await Promise.all([decide(tokenAdm), decide(tokenAdm)]);
    expect(repeated.map(response => response.status)).toEqual([200, 200]);
    expect((await decide(tokenAdm, reviewId, 36)).status).toBe(409);
    const queue = decodeHeldQueue(await (await get(handler, path, tokenAdm)).json());
    const wallet = Ledger.parseState(await (await get(handler, "/api/machines/billing-ledger", tokenA)).json());
    const keys = decodeKeySpend(await (await get(handler, "/api/machines/workspace-keys", tokenA)).json());
    const teams = decodeProjectSpend(await (await get(handler, "/api/machines/teams", tokenA)).json());
    const use = Usage.parseState(await (await get(handler, "/api/machines/usage", tokenA)).json());
    expect({
      held: queue.held,
      decision: queue.recent.map(row =>
        ({ id: row.usage, charged: row.charged, evidence: row.evidence, admin: row.admin })),
      balance: wallet?.balance,
      refunds: wallet?.entries.filter(row => row.kind === "Refund"),
      key: keys.keys[0]?.spent,
      project: teams.teams[0]?.projects[0]?.spent,
      usage: use?.rows.map(row => ({ id: row.id, status: row.status, cost: row.cost })),
    }).toEqual({
      held: [],
      decision: [{ id: reviewId, charged: 35, evidence, admin: walletAdm }],
      balance: 4865,
      refunds: [{ wallet: walletA, kind: "Refund", detail: reviewId, amount: 45 }],
      key: 35,
      project: 35,
      usage: [{ id: reviewId, status: "Complete", cost: 35 }, { id: youngId, status: "Pending", cost: 100 }],
    });
  });

  it('reviewing a metered crash release refunds only journal-proven budget holds (spec/app/billing/index.md, "Story: Recover metered inference after a crash")', async () => {
    const { handler, dir } = makeAppWithDir();
    const reviewId = "held-unproven";
    writeFileSync(join(dir, "usage"), JSON.stringify({ rows: [
      { ...usageRow(reviewId, walletA, "proj-a"), keyId: "key-a", status: "Pending", input: 0, output: 0, cached: -1, providerMs: -1 },
    ] }));
    writeFileSync(join(dir, "billing-ledger"), JSON.stringify({ balance: 4900, entries: [
      { wallet: walletA, kind: "Credit", detail: "deposit-a", amount: 5000 },
      { wallet: walletA, kind: "Reserve", detail: reviewId, amount: 100 },
    ] }));
    writeFileSync(join(dir, "workspace-keys"), JSON.stringify({
      keys: [{ ...apiKey("key-a", apiTokenA, walletA), project: "proj-a", spent: 150 }],
      refundRefs: [],
    }));
    writeFileSync(join(dir, "teams"), JSON.stringify({ releaseRefs: [], teams: [{
      id: "team-a", name: "A team", members: [{ wallet: walletA, role: "Owner" }], invites: [],
      projects: [{ id: "proj-a", name: "A project", budget: 10000, spent: 150, archived: false }],
    }] }));
    writeFileSync(join(dir, "billing-provider-reconciliation"), JSON.stringify({
      bindings: [], costs: [], reviews: [], appliedReviews: [],
      metering: [{
        reference: reviewId, wallet: walletA, keyId: "key-a", keyName: "key-a", project: "proj-a",
        endpoint: "ChatCompletions", model: "model-a", provider: "NearAI", stream: false,
        reserve: 100, day: "2026-01-01", createdAt: 1,
        ledgerReserved: true, usageRecorded: true, requestOpened: true,
        projectHeld: false, keyHeld: false, providerSubmitted: false, closed: false,
      }],
    }));
    const path = "/api/admin/held-credit";
    const response = await handler(new Request("http://localhost" + path, {
      method: "POST", headers: { "content-type": "application/json", cookie: "sonnely_session=" + tokenAdm },
      body: JSON.stringify({ id: reviewId, resolution: "release", charged: 0, evidence: "Provider never received the request" }),
    }));
    expect(response.status).toBe(200);
    const wallet = Ledger.parseState(await (await get(handler, "/api/machines/billing-ledger", tokenA)).json());
    const keys = decodeKeySpend(await (await get(handler, "/api/machines/workspace-keys", tokenA)).json());
    const teams = decodeProjectSpend(await (await get(handler, "/api/machines/teams", tokenA)).json());
    const use = Usage.parseState(await (await get(handler, "/api/machines/usage", tokenA)).json());
    expect({
      balance: wallet?.balance,
      key: keys.keys[0]?.spent,
      project: teams.teams[0]?.projects[0]?.spent,
      usage: use?.rows.map(row => ({ id: row.id, status: row.status, cost: row.cost })),
    }).toEqual({
      balance: 5000,
      key: 150,
      project: 150,
      usage: [{ id: reviewId, status: "Failed", cost: 0 }],
    });
  });

  it('reconciles a live billed request once when NEAR reports its cost (spec/app/billing/index.md, "Story: Reconcile provider costs")', async () => {
    const providerKey = "fixture-provider-key";
    const unavailable = Array.from({ length: 100 }, (_, index) => ({
      reference: `unavailable-${index}`,
      inferenceId: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
    }));
    vi.stubEnv("SONNELY_PUBLIC_INFERENCE", "true");
    const { handler, dir } = makeAppWithDir(false, unavailable.map(binding => usageRow(binding.reference, walletB, "")), undefined, providerKey);
    writeFileSync(join(dir, "billing-provider-reconciliation"), JSON.stringify({ bindings: unavailable, costs: [], reviews: [], appliedReviews: [] }));
    const reference = "6c727d75-712a-54ba-9ebe-5f138149e8ec";
    const reports: Array<readonly string[]> = [];
    let reportedCost = 0;
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, options?: RequestInit) => {
      const request = new Request(input, options);
      if (request.url.endsWith("/v1/billing/costs")) {
        expect(request.headers.get("authorization")).toBe("Bearer " + providerKey);
        const body: unknown = await request.json();
        reports.push(decodeCostRequest(body).requestIds);
        return Response.json({ requests: [
          { requestId: reference, costNanoUsd: reportedCost },
          { requestId: "11111111-1111-4111-8111-111111111111", costNanoUsd: 9 },
        ] });
      }
      expect(request.url).toBe("https://cloud-api.near.ai/v1/chat/completions");
      return Response.json({
        id: "chatcmpl-reconciliation", object: "chat.completion", created: 1,
        model: "deepseek-ai/DeepSeek-V4.1-Flash-1017",
        choices: [{ index: 0, message: { role: "assistant", content: "ready" }, finish_reason: "stop" }],
        usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
      }, { headers: { "x-request-id": "11111111-1111-4111-8111-111111111111" } });
    });
    try {
      const chatRequest = () => new Request("http://localhost/api/sonnely/v1/chat/completions", {
        method: "POST", headers: { authorization: "Bearer " + apiTokenA, "content-type": "application/json" },
        body: JSON.stringify({ model: "deepseek-ai/DeepSeek-V4.1-Flash-1017", messages: [{ role: "user", content: "hello" }], max_tokens: 32 }),
      });
      const unaccepted = await handler(chatRequest());
      expect(unaccepted.status).toBe(403);
      expect((await acceptTerms(handler, tokenA)).status).toBe(200);
      const inference = await handler(chatRequest());
      expect(inference.status).toBe(200);
      const path = "/api/admin/provider-costs";
      const reconcile = (token: string) => handler(new Request("http://localhost" + path, {
        method: "POST", headers: { cookie: "sonnely_session=" + token },
      }));
      expect((await get(handler, path, tokenA)).status).toBe(403);
      expect((await reconcile(tokenFin)).status).toBe(403);
      expect(await (await reconcile(tokenAdm)).json()).toEqual({ count: 0 });
      const before = await (await get(handler, path, tokenFin)).json() as { reconciled: number; customerMicros: number; providerNano: number; pending: number; canReconcile: boolean; rows: { reference: string; providerNano: number | null }[] };
      expect({ ...before, rows: before.rows.length, fields: Object.keys(before.rows[0] ?? {}).sort() }).toEqual({
        reconciled: 0, customerMicros: 0, providerNano: 0, pending: 101, canReconcile: false, rows: 101,
        fields: ["customerMicros", "inferenceId", "providerNano", "reference", "status"],
      });
      reportedCost = 1_250;
      expect(await (await reconcile(tokenAdm)).json()).toEqual({ count: 1 });
      expect(await (await reconcile(tokenAdm)).json()).toEqual({ count: 0 });
      const usage = Usage.parseState(await (await get(handler, "/api/machines/usage", tokenA)).json());
      const report = (await (await get(handler, path, tokenAdm)).json()) as unknown as { reconciled: number; customerMicros: number; providerNano: number; pending: number; canReconcile: boolean; rows: { reference: string; inferenceId: string; customerMicros: number; providerNano: number | null; status: string }[] };
      const row = report.rows.find((item) => item.status === "reconciled" && item.providerNano === 1_250);
      expect({ ...report, rows: row }).toEqual({
        reconciled: 1, customerMicros: usage?.rows[0]?.cost, providerNano: 1_250, pending: 100, canReconcile: true,
        rows: expect.objectContaining({ customerMicros: usage?.rows[0]?.cost, providerNano: 1_250, status: "reconciled" }) as unknown,
      });
      const unavailableIds = unavailable.map(binding => binding.inferenceId);
      expect(reports).toEqual([
        unavailableIds, [reference], unavailableIds, [reference], unavailableIds,
      ]);
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  });


  // spec/app/admin/referrals.md, "A referral's reward only moves forward"; spec/app/billing/deposits.md, "Story: Finalize a paid intent"
  it("marks a referred wallet funded when its finalized deposit is credited", async () => {
    const { handler, dir } = makeAppWithDir(true);
    expect((await acceptTerms(handler, tokenA)).status).toBe(200);
    const response = await handler(new Request("http://localhost/api/billing/deposits/confirm", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: "sonnely_session=" + tokenA },
      body: JSON.stringify({ reference: "ref-funded" }),
    }));
    const body = await response.json() as { ok?: boolean };
    const referrals = JSON.parse(readFileSync(join(dir, "admin-referrals"), "utf8")) as { signups: { stage: string }[] };
    const ledger = JSON.parse(readFileSync(join(dir, "billing-ledger"), "utf8")) as { entries: { kind: string; detail: string }[] };
    expect({
      status: response.status,
      ok: body.ok,
      stage: referrals.signups[0]?.stage,
      credited: ledger.entries.some((entry) => entry.kind === "Credit" && entry.detail === "ref-funded"),
    }).toEqual({ status: 200, ok: true, stage: "Funded", credited: true });
  });

  // spec/app/teams.md, "A team, its members, invites and projects"
  it("shows teams only to their members", async () => {
    const handler = makeApp();
    const a = await (await get(handler, "/api/machines/teams", tokenA)).json() as { teams: unknown[] };
    const b = await (await get(handler, "/api/machines/teams", tokenB)).json() as { teams: unknown[] };
    expect({ a: a.teams.length, b: b.teams.length }).toEqual({ a: 1, b: 0 });
  });

  // spec/app/usage.md, "Every usage row belongs to the wallet that metered it"
  it("shows project usage to teammates without exposing workspace usage", async () => {
    const { handler } = makeAppWithDir(false, [
      usageRow("request-project", walletB, "proj-a"),
      usageRow("request-workspace", walletB, ""),
    ]);
    const inviteFirstAdmin = await postMachine(handler, "teams", { type: "invite", teamId: "team-a", actor: walletA, wallet: walletB, role: "Admin", expiresAt: 1000, now: 1 }, tokenA);
    const acceptFirstAdmin = await postMachine(handler, "teams", { type: "respond", teamId: "team-a", actor: walletB, accept: true, now: 2 }, tokenB);
    const inviteSecondAdmin = await postMachine(handler, "teams", { type: "invite", teamId: "team-a", actor: walletA, wallet: walletFin, role: "Admin", expiresAt: 1000, now: 3 }, tokenA);
    const acceptSecondAdmin = await postMachine(handler, "teams", { type: "respond", teamId: "team-a", actor: walletFin, accept: true, now: 4 }, tokenFin);
    const inviteMember = await postMachine(handler, "teams", { type: "invite", teamId: "team-a", actor: walletA, wallet: walletOp, role: "Member", expiresAt: 1000, now: 5 }, tokenA);
    const acceptMember = await postMachine(handler, "teams", { type: "respond", teamId: "team-a", actor: walletOp, accept: true, now: 6 }, tokenOp);
    const ids = (rows: { id: string }[]) => rows.map((row) => row.id);
    const owner = await (await get(handler, "/api/machines/usage", tokenA)).json() as { rows: { id: string }[] };
    const firstAdmin = await (await get(handler, "/api/machines/usage", tokenB)).json() as { rows: { id: string }[] };
    const secondAdmin = await (await get(handler, "/api/machines/usage", tokenFin)).json() as { rows: { id: string }[] };
    const member = await (await get(handler, "/api/machines/usage", tokenOp)).json() as { rows: { id: string }[] };
    const outsider = await (await get(handler, "/api/machines/usage", tokenAdm)).json() as { rows: { id: string }[] };
    expect({
      setup: [inviteFirstAdmin.status, acceptFirstAdmin.status, inviteSecondAdmin.status, acceptSecondAdmin.status, inviteMember.status, acceptMember.status],
      owner: ids(owner.rows),
      firstAdmin: ids(firstAdmin.rows),
      secondAdmin: ids(secondAdmin.rows),
      member: ids(member.rows),
      outsider: ids(outsider.rows),
    }).toEqual({
      setup: [200, 200, 200, 200, 200, 200],
      owner: ["request-project"],
      firstAdmin: ["request-project", "request-workspace"],
      secondAdmin: ["request-project"],
      member: ["request-project"],
      outsider: [],
    });
  });

  // spec/app/support.md, "A ticket and its replies"
  it("shows tickets only to their owner and strips internal staff replies", async () => {
    const handler = makeApp();
    const a = await (await get(handler, "/api/machines/support", tokenA)).json() as { tickets: { replies: { visibility: string }[] }[] };
    const b = await (await get(handler, "/api/machines/support", tokenB)).json() as { tickets: unknown[] };
    expect({
      aTickets: a.tickets.length,
      aReplies: a.tickets[0]?.replies.map((r) => r.visibility),
      bTickets: b.tickets.length,
    }).toEqual({ aTickets: 1, aReplies: ["Public"], bTickets: 0 });
  });

  // spec/app/support.md, "A ticket and its replies"; spec/app/admin/operators.md, "Operator roles"
  it("shows the full staff queue only to support and administrators", async () => {
    const handler = makeApp();
    const read = async (token: string) => (await get(handler, "/api/machines/support", token)).json() as Promise<{ tickets: { wallet: string; replies: { visibility: string }[] }[] }>;
    const [op, adm, fin] = [await read(tokenOp), await read(tokenAdm), await read(tokenFin)];
    expect({
      supportTickets: op.tickets.length,
      supportReplies: op.tickets[0]?.replies.map((r) => r.visibility),
      adminTickets: adm.tickets.length,
      adminReplies: adm.tickets[0]?.replies.map((r) => r.visibility),
      financeTickets: fin.tickets.length,
    }).toEqual({
      supportTickets: 1,
      supportReplies: ["Internal", "Public"],
      adminTickets: 1,
      adminReplies: ["Internal", "Public"],
      financeTickets: 0,
    });
  });

  function post(handler: (request: Request) => Promise<Response>, body: unknown, token: string) {
    return handler(new Request("http://localhost/api/machines/support", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: "sonnely_session=" + token },
      body: JSON.stringify(body),
    }));
  }

  // spec/app/support.md, "The team can reply publicly or note internally"
  it("accepts a staff reply from an operator and forces the author to the operator wallet", async () => {
    const handler = makeApp();
    const spoofed = await post(handler, { type: "staffReply", id: "ticket-a", body: "looking into it", visibility: "Internal", author: walletA, now: 10 }, tokenOp);
    const state = await (await get(handler, "/api/machines/support", tokenOp)).json() as { tickets: { replies: { authorWallet: string; visibility: string }[] }[] };
    expect({
      status: spoofed.status,
      authors: state.tickets[0]?.replies.map((r) => r.authorWallet),
    }).toEqual({ status: 200, authors: ["op", "op", walletOp] });
  });

  // spec/app/support.md, "Story: Move a request through its states"
  // spec/app/support.md, "Story: Assign ownership"
  it("refuses staff events from customers and finance and accepts them from support and administrators", async () => {
    const handler = makeApp();
    const customerReply = await post(handler, { type: "staffReply", id: "ticket-a", body: "sneaky", visibility: "Public", author: walletA, now: 10 }, tokenA);
    const customerState = await post(handler, { type: "setState", id: "ticket-a", status: "Resolved", now: 11 }, tokenA);
    const customerAssign = await post(handler, { type: "assignOwner", id: "ticket-a", wallet: walletA, now: 12 }, tokenA);
    const financeReply = await post(handler, { type: "staffReply", id: "ticket-a", body: "finance snooping", visibility: "Internal", author: walletFin, now: 13 }, tokenFin);
    const financeState = await post(handler, { type: "setState", id: "ticket-a", status: "Resolved", now: 14 }, tokenFin);
    const financeAssign = await post(handler, { type: "assignOwner", id: "ticket-a", wallet: walletFin, now: 15 }, tokenFin);
    const opState = await post(handler, { type: "setState", id: "ticket-a", status: "Resolved", now: 16 }, tokenOp);
    const opAssign = await post(handler, { type: "assignOwner", id: "ticket-a", wallet: walletOp, now: 17 }, tokenOp);
    const adminReply = await post(handler, { type: "staffReply", id: "ticket-a", body: "admin review", visibility: "Internal", author: walletAdm, now: 18 }, tokenAdm);
    const state = await (await get(handler, "/api/machines/support", tokenOp)).json() as { tickets: { state: string; assignedTo: string; replies: unknown[] }[] };
    expect({
      nonStaffStatuses: [customerReply.status, customerState.status, customerAssign.status, financeReply.status, financeState.status, financeAssign.status],
      staffStatuses: [opState.status, opAssign.status, adminReply.status],
      ticket: state.tickets[0] ? { state: state.tickets[0].state, assignedTo: state.tickets[0].assignedTo, replies: state.tickets[0].replies.length } : undefined,
    }).toEqual({
      nonStaffStatuses: [403, 403, 403, 403, 403, 403],
      staffStatuses: [200, 200, 200],
      ticket: { state: "Resolved", assignedTo: walletOp, replies: 3 },
    });
  });

  // spec/app/support.md, "Story: Open a request"
  it("still lets a customer open and reply with the wallet bound to the session", async () => {
    const handler = makeApp();
    const opened = await post(handler, { type: "open", id: "ticket-b", email: "b@x.com", topic: "Billing", message: "help me", wallet: walletOp, now: 20 }, tokenB);
    const replied = await post(handler, { type: "reply", id: "ticket-b", body: "more detail", now: 21 }, tokenB);
    const state = await (await get(handler, "/api/machines/support", tokenB)).json() as { tickets: { id: string; wallet: string }[] };
    expect({
      statuses: [opened.status, replied.status],
      tickets: state.tickets.map((t) => ({ id: t.id, wallet: t.wallet })),
    }).toEqual({
      statuses: [200, 200],
      tickets: [{ id: "ticket-b", wallet: walletB }],
    });
  });

  // spec/app/support.md, "A wallet opens at most five requests in a rolling day"
  it("refuses a sixth open in the rolling day even when the client spreads the timestamps", async () => {
    const handler = makeApp();
    const clientTimes = [0, 1, 2, 3, 4, 86_400_000];
    const statuses: number[] = [];
    for (const [index, now] of clientTimes.entries()) {
      const response = await post(handler, { type: "open", id: "limited-" + index, email: "b@x.com", topic: "Billing", message: "help", wallet: walletB, now }, tokenB);
      statuses.push(response.status);
    }
    expect(statuses).toEqual([200, 200, 200, 200, 200, 409]);
  });

  // spec/app/support.md, "A ticket and its replies"; spec/app/support.md, "The customer can reply on their request"
  it("refuses oversized request and reply fields", async () => {
    const handler = makeApp();
    const open = (id: string, overrides: Record<string, unknown>) => post(handler, {
      type: "open", id, email: "b@x.com", topic: "Billing", message: "help", wallet: walletB, now: 30, ...overrides,
    }, tokenB);
    const longEmail = await open("long-email", { email: "a".repeat(255) });
    const longTopic = await open("long-topic", { topic: "a".repeat(61) });
    const longMessage = await open("long-message", { message: "a".repeat(3001) });
    const longReply = await post(handler, { type: "reply", id: "ticket-a", body: "a".repeat(4001), now: 31 }, tokenA);
    expect([longEmail.status, longTopic.status, longMessage.status, longReply.status]).toEqual([409, 409, 409, 409]);
  });

  // spec/app/console/chat.md, "The playground is the threads, the open one and the chosen model"
  it("keeps each wallet's chat threads in its own machine instance", async () => {
    const handler = makeApp();
    const a = await (await get(handler, "/api/machines/console__chat", tokenA)).json() as { threads: unknown[] };
    const b = await (await get(handler, "/api/machines/console__chat", tokenB)).json() as { threads: unknown[] };
    const anon = await get(handler, "/api/machines/console__chat");
    expect({ a: a.threads.length, b: b.threads.length, anonStatus: anon.status }).toEqual({ a: 1, b: 0, anonStatus: 401 });
  });

  // spec/app/console/chat.md, "Story: Converse with a model"
  it("writes to a wallet's own instance without touching another wallet's", async () => {
    const handler = makeApp();
    const writeToChat = (digest: string, thread: string) => handler(new Request("http://localhost/api/machines/console__chat", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: "sonnely_session=" + tokenB, "x-sonnely-chat-session": digest },
      body: JSON.stringify({ type: "send", id: thread, model: "m", text: "hello" }),
    }));
    const stale = await writeToChat(sessionDigest(tokenA), "stale-thread");
    const write = await writeToChat(sessionDigest(tokenB), "thread-b");
    const a = await (await get(handler, "/api/machines/console__chat", tokenA)).json() as { threads: { id: string }[] };
    const b = await (await get(handler, "/api/machines/console__chat", tokenB)).json() as { threads: { id: string }[] };
    expect({
      writeOk: write.status,
      staleStatus: stale.status,
      aIds: a.threads.map((t) => t.id),
      bIds: b.threads.map((t) => t.id),
    }).toEqual({ writeOk: 200, staleStatus: 409, aIds: ["thread-a"], bIds: ["thread-b"] });
  });

  // spec/app/gateway/batch.md, "Story: Run a resumable batch"
  it("keeps each wallet's batch job in its own instance", async () => {
    const handler = makeApp();
    const created = await batchWrite(handler, "POST", "/api/sonnely/batch", apiTokenA, { id: jobA, filename: "a.jsonl", customIds: ["row-1", "row-2"] });
    const a = await (await batchRead(handler, apiTokenA)).json() as { tag: string; job?: { id: string; rows: { status: string }[] } };
    const b = await (await batchRead(handler, apiTokenB)).json() as { tag: string };
    const anon = await handler(new Request("http://localhost/api/sonnely/batch"));
    expect({
      created: created.status,
      aTag: a.tag,
      aId: a.job?.id,
      aRows: a.job?.rows.map((row) => row.status),
      bTag: b.tag,
      anonStatus: anon.status,
    }).toEqual({ created: 200, aTag: "Running", aId: jobA, aRows: ["Queued", "Queued"], bTag: "Empty", anonStatus: 401 });
  });

  // spec/app/gateway/batch.md, "Story: Run a resumable batch"
  it("writes to a wallet's own batch instance without touching another wallet's", async () => {
    const handler = makeApp();
    await batchWrite(handler, "POST", "/api/sonnely/batch", apiTokenA, { id: jobA, filename: "a.jsonl", customIds: ["row-1"] });
    const clearedByB = await batchWrite(handler, "DELETE", "/api/sonnely/batch", apiTokenB);
    const interruptedByB = await batchWrite(handler, "POST", "/api/sonnely/batch/interrupt", apiTokenB, { customId: "row-1" });
    const createdByB = await batchWrite(handler, "POST", "/api/sonnely/batch", apiTokenB, { id: jobB, filename: "b.jsonl", customIds: ["row-9"] });
    const a = await (await batchRead(handler, apiTokenA)).json() as { tag: string; job?: { id: string; rows: { customId: string }[] } };
    const b = await (await batchRead(handler, apiTokenB)).json() as { tag: string; job?: { id: string; rows: { customId: string }[] } };
    expect({
      clearedByB: clearedByB.status,
      interruptedByB: interruptedByB.status,
      createdByB: createdByB.status,
      aId: a.job?.id,
      aRows: a.job?.rows.map((row) => row.customId),
      bId: b.job?.id,
      bRows: b.job?.rows.map((row) => row.customId),
    }).toEqual({ clearedByB: 409, interruptedByB: 409, createdByB: 200, aId: jobA, aRows: ["row-1"], bId: jobB, bRows: ["row-9"] });
  });

  // spec/app/gateway/batch.md, "Story: Run a resumable batch"
  it("resolves the console session wallet to the same batch instance as its bearer key", async () => {
    const handler = makeApp();
    const created = await handler(new Request("http://localhost/api/sonnely/batch", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: "sonnely_session=" + tokenA },
      body: JSON.stringify({ id: jobA, filename: "a.jsonl", customIds: ["row-1"] }),
    }));
    const sessionView = await (await get(handler, "/api/sonnely/batch", tokenA)).json() as { tag: string; job?: { id: string } };
    const bearerView = await (await batchRead(handler, apiTokenA)).json() as { tag: string; job?: { id: string } };
    const otherSession = await (await get(handler, "/api/sonnely/batch", tokenB)).json() as { tag: string };
    const sendRow = (token: string, wallet: string, job: string) => handler(new Request("http://localhost/api/sonnely/batch/chat", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: "sonnely_session=" + token,
        "x-sonnely-batch-wallet": wallet,
        "idempotency-key": "batch:" + job + ":0",
      },
      body: JSON.stringify({ model: "deepseek-ai/DeepSeek-V4.1-Flash-1017", messages: [{ role: "user", content: "hello" }] }),
    }));
    const termsRefusal = await sendRow(tokenA, walletA, jobA);
    expect([termsRefusal.status, termsRefusal.headers.get("x-sonnely-request-id")]).toEqual([403, null]);
    expect((await acceptTerms(handler, tokenA)).status).toBe(200);
    expect((await acceptTerms(handler, tokenB)).status).toBe(200);
    expect((await batchWrite(handler, "POST", "/api/sonnely/batch", apiTokenB, { id: jobB, filename: "b.jsonl", customIds: ["row-1"] })).status).toBe(200);
    const row = await sendRow(tokenA, walletA, jobA);
    const noCreditRow = await sendRow(tokenB, walletB, jobB);
    expect({
      created: created.status,
      sessionTag: sessionView.tag,
      sessionId: sessionView.job?.id,
      bearerTag: bearerView.tag,
      bearerId: bearerView.job?.id,
      otherTag: otherSession.tag,
      row: row.status,
      reference: /^idem[a-f0-9]{32}$/.test(row.headers.get("x-sonnely-request-id") ?? ""),
      noCreditRow: noCreditRow.status,
      noCreditReference: noCreditRow.headers.get("x-sonnely-request-id"),
    }).toEqual({ created: 200, sessionTag: "Running", sessionId: jobA, bearerTag: "Running", bearerId: jobA, otherTag: "Empty", row: 200, reference: true, noCreditRow: 402, noCreditReference: null });
  });

  // spec/app/keys.md, "Endpoint scopes form a capability matrix"
  it("refuses inference-only keys on batch routes and serves batch-scope keys", async () => {
    const handler = makeApp();
    const inferenceToken = "row-security-inference-only";
    const batchToken = "row-security-batch-only";
    const createScopedKey = (id: string, token: string, scopes: string[]) =>
      postMachine(handler, "workspace-keys", keyEvent({
        id,
        prefix: "sonnely_live_" + id,
        hash: createHash("sha256").update(token).digest("hex"),
        scopes,
      }), tokenA);
    const inferenceCreated = await createScopedKey("key-inference-only", inferenceToken, ["inference"]);
    const batchCreated = await createScopedKey("key-batch-only", batchToken, ["batch"]);
    const inferenceBatch = await batchWrite(handler, "POST", "/api/sonnely/batch", inferenceToken, { id: jobB, filename: "refused.jsonl", customIds: ["row-1"] });
    const batchCreate = await batchWrite(handler, "POST", "/api/sonnely/batch", batchToken, { id: jobA, filename: "batch.jsonl", customIds: ["row-1"] });
    const chatBody = JSON.stringify({ model: "deepseek-ai/DeepSeek-V4.1-Flash-1017", messages: [{ role: "user", content: "hello" }] });
    const batchInference = await handler(new Request("http://localhost/api/sonnely/v1/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer " + batchToken },
      body: chatBody,
    }));
    const sendRow = (token: string, index: number) => handler(new Request("http://localhost/api/sonnely/batch/chat", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer " + token,
        "x-sonnely-batch-wallet": walletA,
        "idempotency-key": "batch:" + jobA + ":" + index,
      },
      body: chatBody,
    }));
    const termsRefusal = await sendRow(batchToken, 0);
    expect([termsRefusal.status, termsRefusal.headers.get("x-sonnely-request-id")]).toEqual([403, null]);
    expect((await acceptTerms(handler, tokenA)).status).toBe(200);
    const batchRow = await sendRow(batchToken, 0);
    const inferenceBatchRow = await sendRow(inferenceToken, 1);
    const settled = await (await batchRead(handler, batchToken)).json() as { tag: string; job?: { rows: { status: string }[] } };
    expect({
      inferenceCreated: inferenceCreated.status,
      batchCreated: batchCreated.status,
      inferenceBatch: inferenceBatch.status,
      batchCreate: batchCreate.status,
      batchInference: batchInference.status,
      batchRow: batchRow.status,
      inferenceBatchRow: inferenceBatchRow.status,
      settledRow: settled.job?.rows[0]?.status,
    }).toEqual({ inferenceCreated: 200, batchCreated: 200, inferenceBatch: 402, batchCreate: 200, batchInference: 402, batchRow: 200, inferenceBatchRow: 402, settledRow: "Succeeded" });
  });

  // spec/app/gateway/batch.md, "Story: Run a resumable batch"
  it("serves session and bearer batch rows through the same server-owned record", async () => {
    const handler = makeApp();
    expect((await acceptTerms(handler, tokenA)).status).toBe(200);
    const created = await handler(new Request("http://localhost/api/sonnely/batch", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: "sonnely_session=" + tokenA },
      body: JSON.stringify({ id: jobA, filename: "a.jsonl", customIds: ["row-1", "row-2"] }),
    }));
    const chatBody = JSON.stringify({ model: "deepseek-ai/DeepSeek-V4.1-Flash-1017", messages: [{ role: "user", content: "hello" }] });
    const rowHeaders = {
      "content-type": "application/json",
      "x-sonnely-batch-wallet": walletA,
    };
    const sessionRow = await handler(new Request("http://localhost/api/sonnely/batch/chat", {
      method: "POST",
      headers: { ...rowHeaders, cookie: "sonnely_session=" + tokenA, "idempotency-key": "batch:" + jobA + ":0" },
      body: chatBody,
    }));
    const bearerRow = await handler(new Request("http://localhost/api/sonnely/batch/chat", {
      method: "POST",
      headers: { ...rowHeaders, authorization: "Bearer " + apiTokenA, "idempotency-key": "batch:" + jobA + ":1" },
      body: chatBody,
    }));
    const unknownJob = await handler(new Request("http://localhost/api/sonnely/batch/chat", {
      method: "POST",
      headers: { ...rowHeaders, authorization: "Bearer " + apiTokenA, "idempotency-key": "batch:" + jobB + ":0" },
      body: chatBody,
    }));
    const missingRow = await handler(new Request("http://localhost/api/sonnely/batch/chat", {
      method: "POST",
      headers: { ...rowHeaders, authorization: "Bearer " + apiTokenA, "idempotency-key": "batch:" + jobA + ":8" },
      body: chatBody,
    }));
    const foreignWallet = await handler(new Request("http://localhost/api/sonnely/batch/chat", {
      method: "POST",
      headers: { ...rowHeaders, authorization: "Bearer " + apiTokenA, "x-sonnely-batch-wallet": walletB, "idempotency-key": "batch:" + jobA + ":0" },
      body: chatBody,
    }));
    const final = await (await batchRead(handler, apiTokenA)).json() as { tag: string; job?: { id: string; inFlight: string; rows: { status: string }[] } };
    const consoleMachine = await get(handler, "/api/machines/gateway-batch", tokenA);
    const consoleMachineState = await consoleMachine.json() as { tag: string; job?: { id: string } };
    const replacement = await batchWrite(handler, "POST", "/api/sonnely/batch", apiTokenA, { id: jobB, filename: "b.jsonl", customIds: ["row-1"] });
    const browserImport = await handler(new Request("http://localhost/api/sonnely/batch", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: "sonnely_session=" + tokenA },
      body: JSON.stringify({ id: jobA, filename: "a.jsonl", customIds: ["row-1"] }),
    }));
    const obsoleteClear = await handler(new Request("http://localhost/api/sonnely/batch?job_id=" + jobA, {
      method: "DELETE", headers: { cookie: "sonnely_session=" + tokenA },
    }));
    const unchangedJob = await (await batchRead(handler, apiTokenA)).json() as { job?: { id: string } };
    expect({
      created: created.status,
      sessionRow: sessionRow.status,
      bearerRow: bearerRow.status,
      unknownJob: unknownJob.status,
      missingRow: missingRow.status,
      foreignWallet: foreignWallet.status,
      consoleMachine: consoleMachine.status,
      consoleMachineJob: consoleMachineState.job?.id,
      job: final.job?.id,
      inFlight: final.job?.inFlight,
      rows: final.job?.rows.map((row) => row.status),
      replacement: replacement.status,
      browserImport: browserImport.status,
      obsoleteClear: obsoleteClear.status,
      unchangedJob: unchangedJob.job?.id,
    }).toEqual({
      created: 200,
      sessionRow: 200,
      bearerRow: 200,
      unknownJob: 409,
      missingRow: 409,
      foreignWallet: 403,
      consoleMachine: 200,
      consoleMachineJob: jobA,
      job: jobA,
      inFlight: "",
      rows: ["Succeeded", "Succeeded"],
      replacement: 200,
      browserImport: 409,
      obsoleteClear: 409,
      unchangedJob: jobB,
    });
  });

  // spec/app/gateway/batch.md, "A sent row reaches a verdict"
  it("keeps a replacement batch in flight when its predecessor returns late", async () => {
    vi.stubEnv("SONNELY_PUBLIC_INFERENCE", "true");
    const { handler } = makeAppWithDir(false, [], undefined, "fixture-provider-key");
    const firstArrived = Promise.withResolvers<void>();
    const secondArrived = Promise.withResolvers<void>();
    const firstReply = Promise.withResolvers<Response>();
    const secondReply = Promise.withResolvers<Response>();
    const providerReply = () => Response.json({
      id: "chatcmpl-batch", object: "chat.completion", created: 1,
      model: "deepseek-ai/DeepSeek-V4.1-Flash-1017",
      choices: [{ index: 0, message: { role: "assistant", content: "ready" }, finish_reason: "stop" }],
      usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
    });
    let arrivals = 0;
    vi.stubGlobal("fetch", (input: RequestInfo | URL, options?: RequestInit) => {
      expect(new Request(input, options).url).toBe("https://cloud-api.near.ai/v1/chat/completions");
      arrivals += 1;
      if (arrivals === 1) {
        firstArrived.resolve();
        return firstReply.promise;
      }
      secondArrived.resolve();
      return secondReply.promise;
    });
    try {
      const create = (id: string) => batchWrite(handler, "POST", "/api/sonnely/batch", apiTokenA, { id, filename: "work.jsonl", customIds: ["row-1"] });
      const send = (id: string) => handler(new Request("http://localhost/api/sonnely/batch/chat", {
        method: "POST",
        headers: { authorization: "Bearer " + apiTokenA, "content-type": "application/json", "x-sonnely-batch-wallet": walletA,
          "idempotency-key": "batch:" + id + ":0" },
        body: JSON.stringify({ model: "deepseek-ai/DeepSeek-V4.1-Flash-1017", messages: [{ role: "user", content: "hello" }], max_tokens: 32 }),
      }));
      expect((await acceptTerms(handler, tokenA)).status).toBe(200);
      expect((await create(jobA)).status).toBe(200);
      const first = send(jobA);
      expect(await Promise.race([firstArrived.promise, first.then((response) => response.status)])).toBeUndefined();
      expect((await create(jobB)).status).toBe(200);
      const second = send(jobB);
      expect(await Promise.race([secondArrived.promise, second.then((response) => response.status)])).toBeUndefined();
      firstReply.resolve(providerReply());
      const late = await first;
      const active = Batch.parseState(await (await batchRead(handler, apiTokenA)).json());
      secondReply.resolve(providerReply());
      const settled = await second;
      const final = Batch.parseState(await (await batchRead(handler, apiTokenA)).json());
      expect({
        late: late.status, settled: settled.status, arrivals,
        active: active?.tag === "Running" ? [active.job.id, active.job.inFlight, active.job.rows[0]?.status] : undefined,
        final: final?.tag === "Running" ? [final.job.id, final.job.inFlight, final.job.rows[0]?.status] : undefined,
      }).toEqual({
        late: 200, settled: 200, arrivals: 2,
        active: [jobB, "row-1", "Sending"],
        final: [jobB, "", "Succeeded"],
      });
    } finally {
      firstReply.resolve(providerReply());
      secondReply.resolve(providerReply());
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  });

  // spec/app/gateway/batch.md, "An interrupted or blocked row can be sent again"
  it("keeps a credit-blocked batch row retryable in the server-owned record", async () => {
    const { handler, dir } = makeAppWithDir();
    expect((await acceptTerms(handler, tokenA)).status).toBe(200);
    writeFileSync(join(dir, "billing-ledger"), JSON.stringify({ balance: 0, entries: [] }));
    const created = await handler(new Request("http://localhost/api/sonnely/batch", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer " + apiTokenA },
      body: JSON.stringify({ id: jobA, filename: "a.jsonl", customIds: ["row-1"] }),
    }));
    const row = () => handler(new Request("http://localhost/api/sonnely/batch/chat", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer " + apiTokenA,
        "x-sonnely-batch-wallet": walletA,
        "idempotency-key": "batch:" + jobA + ":0",
      },
      body: JSON.stringify({ model: "deepseek-ai/DeepSeek-V4.1-Flash-1017", messages: [{ role: "user", content: "hello" }] }),
    }));
    const first = await row();
    const second = await row();
    const final = await (await batchRead(handler, apiTokenA)).json() as { job?: { inFlight: string; rows: { status: string }[] } };
    expect({
      created: created.status,
      first: first.status,
      second: second.status,
      inFlight: final.job?.inFlight,
      row: final.job?.rows[0]?.status,
    }).toEqual({ created: 200, first: 402, second: 402, inFlight: "", row: "Blocked" });
  });

  // spec/app/gateway/batch.md, "Story: Run a resumable batch"; spec/app/console/batch.md, "The gateway owns row state"
  it("recovers a saved console batch and keeps prior bearer charges bound to their rows", async () => {
    const legacyRef = idempotentRef(walletA, "key-a", "batch:" + jobA + ":0");
    const previousUsage = { ...usageRow(legacyRef, walletA, ""), keyId: "key-a", keyName: "key-a", cost: 40 };
    const { handler, dir } = makeAppWithDir(false, [previousUsage]);
    writeFileSync(join(dir, encodeURIComponent("console__batch:" + walletA)), JSON.stringify({
      tag: "Working", id: jobA, filename: "saved.jsonl", rows: [
        { customId: "charged", model: "deepseek-ai/DeepSeek-V4.1-Flash-1017", status: "Queued", detail: "" },
        { customId: "interrupted", model: "deepseek-ai/DeepSeek-V4.1-Flash-1017", status: "Sending", detail: "" },
      ],
    }));
    writeFileSync(join(dir, "billing-ledger"), JSON.stringify({ balance: 5000 - 40, entries: [
      { wallet: walletA, kind: "Credit", detail: "funded", amount: 5000 },
      { wallet: walletA, kind: "Reserve", detail: legacyRef, amount: 100 },
      { wallet: walletA, kind: "Release", detail: legacyRef, amount: 100 },
      { wallet: walletA, kind: "Charge", detail: legacyRef, amount: 40 },
    ] }));
    expect((await acceptTerms(handler, tokenA)).status).toBe(200);
    const body = JSON.stringify({ model: "deepseek-ai/DeepSeek-V4.1-Flash-1017", messages: [{ role: "user", content: "hello" }] });
    const sameRow = (index: number) => handler(new Request("http://localhost/api/sonnely/batch/chat", {
      method: "POST",
      headers: { cookie: "sonnely_session=" + tokenA, "content-type": "application/json", "x-sonnely-batch-wallet": walletA,
        "idempotency-key": "batch:" + jobA + ":" + index },
      body,
    }));
    const migrated = await (await get(handler, "/api/machines/gateway-batch", tokenA)).json() as { job?: { id: string; inFlight: string } };
    const recovered = await sameRow(1);
    const existing = await sameRow(0);
    const final = await (await batchRead(handler, apiTokenA)).json() as { job?: { rows: { status: string; reference: string }[] } };
    const stored = Ledger.parseState(JSON.parse(readFileSync(join(dir, "billing-ledger"), "utf8")));
    expect({
      migrated: [migrated.job?.id, migrated.job?.inFlight],
      recovered: recovered.status,
      existing: [existing.status, existing.headers.get("x-sonnely-request-id")],
      rows: final.job?.rows.map((row) => row.status),
      charges: stored?.entries.filter((entry) => entry.kind === "Charge").map((entry) => entry.detail),
    }).toEqual({
      migrated: [jobA, "interrupted"],
      recovered: 200,
      existing: [409, legacyRef],
      rows: ["Review", "Succeeded"],
      charges: [legacyRef, recovered.headers.get("x-sonnely-request-id")],
    });
  });

  // spec/app/gateway/batch.md, "A row in flight can be interrupted and sent again"
  it("checks the exact checkpoint of an older gateway batch before dispatching it again", async () => {
    const oldKey = "batch:" + jobA + ":00";
    const legacyRef = idempotentRef(walletA, "key-a", oldKey);
    const { handler, dir } = makeAppWithDir();
    writeFileSync(join(dir, encodeURIComponent("gateway-batch:" + walletA)), JSON.stringify({
      tag: "Running", job: { id: jobA, filename: "older.jsonl", createdAt: 1, lastSentAt: 2, inFlight: "row-1",
        rows: [{ customId: "row-1", status: "Sending" }] },
    }));
    writeFileSync(join(dir, "billing-ledger"), JSON.stringify({ balance: 4960, entries: [
      { wallet: walletA, kind: "Credit", detail: "funded", amount: 5000 },
      { wallet: walletA, kind: "Reserve", detail: legacyRef, amount: 100 },
      { wallet: walletA, kind: "Release", detail: legacyRef, amount: 100 },
      { wallet: walletA, kind: "Charge", detail: legacyRef, amount: 40 },
    ] }));
    expect((await acceptTerms(handler, tokenA)).status).toBe(200);
    const send = (key: string) => handler(new Request("http://localhost/api/sonnely/batch/chat", {
      method: "POST",
      headers: { authorization: "Bearer " + apiTokenA, "content-type": "application/json", "x-sonnely-batch-wallet": walletA, "idempotency-key": key },
      body: JSON.stringify({ model: "deepseek-ai/DeepSeek-V4.1-Flash-1017", messages: [{ role: "user", content: "hello" }] }),
    }));
    const ambiguous = await send("batch:" + jobA + ":0");
    const original = await send(oldKey);
    const state = Batch.parseState(await (await batchRead(handler, apiTokenA)).json());
    const job = state?.tag === "Running" ? state.job : undefined;
    const stored = Ledger.parseState(JSON.parse(readFileSync(join(dir, "billing-ledger"), "utf8")));
    expect({
      ambiguous: [ambiguous.status, ambiguous.headers.get("x-sonnely-request-id")],
      original: [original.status, original.headers.get("x-sonnely-request-id")],
      state: [job?.inFlight, job?.rows[0]?.status, job?.rows[0]?.reference],
      charges: stored?.entries.filter((entry) => entry.kind === "Charge").map((entry) => entry.detail),
    }).toEqual({
      ambiguous: [409, null],
      original: [409, legacyRef],
      state: ["", "Review", legacyRef],
      charges: [legacyRef],
    });
  });

  function postMachine(handler: (request: Request) => Promise<Response>, machine: string, body: unknown, token: string, accept = "application/json") {
    return handler(new Request("http://localhost/api/machines/" + machine, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: "sonnely_session=" + token, accept },
      body: JSON.stringify(body),
    }));
  }

  function keyEvent(overrides: Record<string, unknown> = {}) {
    return {
      type: "create",
      id: "key-new",
      label: "CI key",
      prefix: "sonnely_live_newkey",
      hash: "new-hash",
      project: "",
      scopes: ["inference"],
      cap: 0,
      dailyCap: 0,
      expiresAt: 0,
      now: 1,
      ...overrides,
    };
  }

  // spec/app/teams.md, "An owner or admin can invite; only an owner may offer admin"
  it("rejects invitation wallets that are not valid Solana addresses", async () => {
    const handler = makeApp();
    const directory = { releaseRefs: [], teams: [{ id: "team-guard", name: "Guard", members: [{ wallet: walletA, role: "Owner" as const }], invites: [], projects: [] }] };
    expect({
      invalid: Teams.canInvite(directory, "team-guard", walletA, "not-a-wallet", "Member", 1000, 1),
      valid: Teams.canInvite(directory, "team-guard", walletA, walletB, "Member", 1000, 1),
    }).toEqual({ invalid: false, valid: true });
    const invalid = await postMachine(handler, "teams", { type: "invite", teamId: "team-a", actor: walletA, wallet: "not-a-wallet", role: "Member", expiresAt: 1000, now: 1 }, tokenA);
    const body = Schema.decodeUnknownSync(Schema.Struct({ error: Schema.String }))(await invalid.json());
    const teams = await (await get(handler, "/api/machines/teams", tokenA)).json() as { teams: Array<{ invites: unknown[] }> };
    expect({ status: invalid.status, error: body.error, invites: teams.teams[0]?.invites.length }).toEqual({
      status: 400,
      error: "Enter a valid Solana wallet address.",
      invites: 0,
    });
  });

  // spec/app/session.md, "A wallet can end only another active session it owns"
  it("revokes only another active session owned by the signing wallet", async () => {
    const handler = makeApp();
    const foreign = await postRevokeSession(handler, { digest: sessionDigest(tokenB) }, tokenA);
    const current = await postRevokeSession(handler, { digest: sessionDigest(tokenA) }, tokenA);
    const other = await postRevokeSession(handler, { digest: sessionDigest(tokenAOther) }, tokenA);
    const repeated = await postRevokeSession(handler, { digest: sessionDigest(tokenAOther) }, tokenA);
    const currentSession = decodeSessionTag(await (await get(handler, "/api/session", tokenA)).json());
    const revokedSession = decodeSessionTag(await (await get(handler, "/api/session", tokenAOther)).json());
    expect({
      foreign: foreign.status,
      current: current.status,
      other: other.status,
      repeated: repeated.status,
      currentSession: currentSession.tag,
      revokedSession: revokedSession.tag,
    }).toEqual({ foreign: 404, current: 409, other: 200, repeated: 200, currentSession: "SignedIn", revokedSession: "SignedOut" });
  });

  // spec/app/support.md, "Every ticket stays well formed and uniquely identified"
  it("answers a refused write without the machine state, however the event is shaped", async () => {
    const handler = makeApp();
    const duplicateOpen = await postMachine(handler, "support", { type: "open", id: "ticket-a", email: "b@x.com", topic: "Billing", message: "help", wallet: walletB, now: 30 }, tokenB);
    const duplicateKey = await postMachine(handler, "workspace-keys", keyEvent({ id: "key-a", prefix: "sonnely_live_key-a", hash: "hash-a" }), tokenB);
    const duplicateTeam = await postMachine(handler, "teams", { type: "createTeam", id: "team-a", name: "copycat", actor: walletB, now: 31 }, tokenB);
    const malformedKey = await postMachine(handler, "workspace-keys", { type: "create", id: "x" }, tokenB, apiErrorMediaType);
    const malformedBody = await malformedKey.json() as unknown;
    const bodies = await Promise.all([duplicateOpen, duplicateKey, duplicateTeam].map(async (r) => JSON.stringify(await r.json())));
    bodies.push(JSON.stringify(malformedBody));
    expect(malformedBody).toEqual({
      error: { message: "NotAnEvent", type: "invalid_request_error", param: null, code: null },
    });
    expect({
      statuses: [duplicateOpen.status, duplicateKey.status, duplicateTeam.status, malformedKey.status],
      leak: bodies.some((body) => body.includes(walletA) || body.includes("internal note") || body.includes("team-a") || body.includes("hash-a") || body.includes('"state"')),
    }).toEqual({ statuses: [409, 409, 409, 400], leak: false });
  });

  // spec/app/teams.md, "A team, its members, invites and projects"
  it("answers an accepted write with the requesting wallet's projected rows only", async () => {
    const handler = makeApp();
    const created = await postMachine(handler, "teams", { type: "createTeam", id: "team-b", name: "B's team", actor: walletB, now: 32 }, tokenB);
    const body = JSON.stringify(await created.json());
    const keyCreated = await postMachine(handler, "workspace-keys", keyEvent(), tokenB);
    const keyBody = JSON.stringify(await keyCreated.json());
    expect({
      status: created.status,
      teamsLeak: body.includes("team-a") || body.includes(walletA),
      teamsOwn: body.includes("team-b"),
      keyStatus: keyCreated.status,
      keyLeak: keyBody.includes("key-a") || keyBody.includes(walletA),
      keyOwn: keyBody.includes("key-new"),
    }).toEqual({ status: 200, teamsLeak: false, teamsOwn: true, keyStatus: 200, keyLeak: false, keyOwn: true });
  });

  // spec/app/admin/referrals.md, "Story: Invite a wallet"; spec/app/admin/crm.md, "Customer profiles are keyed by wallet"
  it("answers referral and profile writes with the wallet's own rows only", async () => {
    const handler = makeApp();
    await postMachine(handler, "admin-referrals", { type: "issueCode", code: "code-b", wallet: walletB }, tokenB);
    const issued = await postMachine(handler, "admin-referrals", { type: "issueCode", code: "code-a", wallet: walletA }, tokenA);
    const issuedBody = JSON.stringify(await issued.json());
    const beforeSave = Date.now();
    const saved = await postMachine(handler, "admin-crm", { type: "saveProfile", wallet: walletA, name: "B", username: "", joined: 1, onboarding: "pending", termsVersion: "", termsAcceptedAt: 0, inviter: "", now: 1 }, tokenB);
    const afterSave = Date.now();
    const savedReply: unknown = await saved.json();
    const savedState = typeof savedReply === "object" && savedReply !== null && "state" in savedReply ? Crm.parseState(savedReply.state) : undefined;
    const refused = await postMachine(handler, "admin-referrals", { type: "issueCode", code: "code-a2", wallet: walletA }, tokenA);
    const refusedBody = JSON.stringify(await refused.json());
    expect({
      issuedStatus: issued.status,
      issuedLeak: issuedBody.includes("code-b"),
      issuedOwn: issuedBody.includes("code-a"),
      savedStatus: saved.status,
      savedWallets: savedState?.profiles.map(({ wallet }) => wallet),
      savedServerTime: savedState?.profiles.every(({ updatedAt }) => updatedAt >= beforeSave && updatedAt <= afterSave),
      refusedLeak: refusedBody.includes("code-b") || refusedBody.includes('"state"'),
    }).toEqual({ issuedStatus: 200, issuedLeak: false, issuedOwn: true, savedStatus: 200, savedWallets: [walletB], savedServerTime: true, refusedLeak: false });
  });

  // spec/app/admin/operators.md, "Operator roles"; spec/app/admin/crm.md, "Customer profiles are keyed by wallet"; spec/app/admin/referrals.md, "Story: Invite a wallet"
  it("scopes CRM and referral machine reads to administrators", async () => {
    const handler = makeApp();
    const profile = await postMachine(handler, "admin-crm", {
      type: "saveProfile", wallet: walletA, name: "Customer A", username: "", joined: 1,
      onboarding: "pending", termsVersion: "", termsAcceptedAt: 0, inviter: "", now: 1,
    }, tokenA);
    const code = await postMachine(handler, "admin-referrals", { type: "issueCode", code: "matrix-code", wallet: walletA }, tokenA);
    const read = async <Shape>(machine: string, token: string) => {
      const response = await get(handler, "/api/machines/" + machine, token);
      return { status: response.status, state: await response.json() as Shape };
    };
    const [crmCustomer, crmSupport, crmFinance, crmAdmin] = await Promise.all([
      read<Crm.Crm>("admin-crm", tokenA), read<Crm.Crm>("admin-crm", tokenOp), read<Crm.Crm>("admin-crm", tokenFin), read<Crm.Crm>("admin-crm", tokenAdm),
    ]);
    const [referralCustomer, referralSupport, referralFinance, referralAdmin] = await Promise.all([
      read<Referrals.Referrals>("admin-referrals", tokenA), read<Referrals.Referrals>("admin-referrals", tokenOp), read<Referrals.Referrals>("admin-referrals", tokenFin), read<Referrals.Referrals>("admin-referrals", tokenAdm),
    ]);
    const seesProfile = (read: { state: Crm.Crm }) => read.state.profiles.some((row) => row.wallet === walletA);
    const seesCode = (read: { state: Referrals.Referrals }) => read.state.codes.some((row) => row.owner === walletA && row.code === "matrix-code");
    expect({
      setup: [profile.status, code.status],
      statuses: [crmCustomer.status, crmSupport.status, crmFinance.status, crmAdmin.status, referralCustomer.status, referralSupport.status, referralFinance.status, referralAdmin.status],
      crm: [crmCustomer, crmSupport, crmFinance, crmAdmin].map(seesProfile),
      referrals: [referralCustomer, referralSupport, referralFinance, referralAdmin].map(seesCode),
    }).toEqual({
      setup: [200, 200],
      statuses: [200, 200, 200, 200, 200, 200, 200, 200],
      crm: [true, false, false, true],
      referrals: [true, false, false, true],
    });
  });

  // spec/app/admin/referrals.md, "Story: Invite a wallet"; spec/app/session.md, "Story: Sign in with a wallet"
  it("credits a parked referral to the verified wallet and recovers a failed write on retry", async () => {
    const { handler, dir } = makeAppWithDir();
    const signer = await generateKeyPairSigner();
    const retrySigner = await generateKeyPairSigner();
    const code = "parked%20invite";
    const invite = "sonnely_referral=" + encodeURIComponent(code);
    const issued = await postMachine(handler, "admin-referrals", { type: "issueCode", code, wallet: walletB }, tokenB);
    expect(issued.status).toBe(200);

    const verified = await verifyNewSession(handler, signer, { cookies: [invite, "sonnely_session=" + tokenA] });
    expect({ status: verified.status, expired: expiredReferral(verified) }).toEqual({ status: 200, expired: true });

    const file = join(dir, "admin-referrals");
    const backup = join(dir, "referrals-backup");
    renameSync(file, backup);
    mkdirSync(file);
    const retryCookie = await (async () => {
      try {
        const signedIn = await verifyNewSession(handler, retrySigner, { cookies: [invite], offchain: true });
        const cookie = issuedCookie(signedIn, "sonnely_session");
        const unavailable = await postReferral(handler, {}, cookie + "; " + invite);
        expect({
          verifyStatus: signedIn.status, signInExpired: expiredReferral(signedIn),
          claimStatus: unavailable.status, claimExpired: expiredReferral(unavailable),
        }).toEqual({ verifyStatus: 200, signInExpired: false, claimStatus: 503, claimExpired: false });
        return cookie;
      } finally {
        rmSync(file, { recursive: true });
        renameSync(backup, file);
      }
    })();

    const retry = await postReferral(handler, {}, retryCookie + "; " + invite);
    const duplicate = await postReferral(handler, {}, retryCookie + "; " + invite);
    expect({
      statuses: [retry.status, duplicate.status], expired: expiredReferral(retry),
      credited: storedReferrals(dir).map((signup) => ({ code: signup.code, wallet: signup.wallet, stage: signup.stage })),
    }).toEqual({
      statuses: [204, 204], expired: true,
      credited: [
        { code, wallet: signer.address, stage: "SignedUp" },
        { code, wallet: retrySigner.address, stage: "SignedUp" },
      ],
    });
  });

  // spec/app/admin/referrals.md, "Story: Invite a wallet"; spec/app/session.md, "Story: Sign in with a wallet"
  it("credits existing sessions through the referral endpoint and refuses direct signup", async () => {
    const { handler, dir } = makeAppWithDir();
    const code = "active-invite";
    const invite = "sonnely_referral=" + code;
    const customer = "sonnely_session=" + tokenA;
    const issued = await postMachine(handler, "admin-referrals", { type: "issueCode", code, wallet: walletB }, tokenB);
    expect(issued.status).toBe(200);
    const event = { type: "signup", code, wallet: walletOp, joined: 1 };
    const anonymous = await postReferral(handler, {}, invite);
    const crossOrigin = await postReferral(handler, { code }, customer, "https://other.example");
    const bypasses = await Promise.all([tokenA, tokenAdm].map((token) => postMachine(handler, "admin-referrals", event, token)));
    expect({
      statuses: [anonymous.status, crossOrigin.status, ...bypasses.map((response) => response.status)],
      expired: expiredReferral(anonymous), credited: storedReferrals(dir),
    }).toEqual({ statuses: [204, 403, 403, 403], expired: false, credited: [] });

    const before = Date.now();
    const first = await postReferral(handler, { code, wallet: walletOp, joined: 1 }, customer);
    const self = await postReferral(handler, {}, "sonnely_session=" + tokenB + "; " + invite);
    const signups = storedReferrals(dir);
    expect({
      statuses: [first.status, self.status], ownCodeExpired: expiredReferral(self),
      signups: signups.map((signup) => ({ code: signup.code, wallet: signup.wallet, stage: signup.stage })),
      usedServerTime: signups.every((signup) => signup.joined >= before && signup.joined <= Date.now()),
    }).toEqual({
      statuses: [204, 204], ownCodeExpired: true,
      signups: [{ code, wallet: walletA, stage: "SignedUp" }], usedServerTime: true,
    });
  });

  // spec/app/admin/operators.md, "Operator roles"; spec/app/admin/crm.md, "An internal note is appended once"; spec/app/admin/crm.md, "A follow-up is created, completed and reopened without losing it"; spec/app/admin/crm.md, "Flags are one row per customer and flag"; spec/app/admin/crm.md, "Saved views belong to their operator"
  it("refuses role-crossing writes and binds evidence for allowed CRM actions", async () => {
    const handler = makeApp();
    const supportGrant = await postMachine(handler, "admin", { type: "grant", wallet: walletOp, role: "Admin", at: 40 }, tokenOp);
    const supportSuspend = await postMachine(handler, "admin", { type: "suspend", id: walletA, at: 41 }, tokenOp);
    const supportNote = await postMachine(handler, "admin-crm", { type: "addNote", id: "note-1", account: walletA, actor: walletOp, note: "support snooping", now: 42 }, tokenOp);
    const supportAdjust = await handler(new Request("http://localhost/api/admin/adjust", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: "sonnely_session=" + tokenOp },
      body: JSON.stringify({ id: "adj-1", activityId: "act-1", account: walletA, delta: 1000, reason: "support should not adjust" }),
    }));
    const financeGrant = await postMachine(handler, "admin", { type: "grant", wallet: walletFin, role: "Admin", at: 43 }, tokenFin);
    const financeAdjust = await handler(new Request("http://localhost/api/admin/adjust", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: "sonnely_session=" + tokenFin },
      body: JSON.stringify({ id: "adj-2", activityId: "act-2", account: walletA, delta: 1000, reason: "finance goodwill credit" }),
    }));
    const before = Date.now();
    const adminNote = await postMachine(handler, "admin-crm", { type: "addNote", id: "note-2", account: walletA, actor: walletA, note: "admin review complete", now: 44 }, tokenAdm);
    const task = await postMachine(handler, "admin-crm", { type: "createTask", id: "follow-up", activityId: "task-activity", account: walletA, assignee: walletOp, creator: walletA, title: "Review customer evidence", dueAt: before + 60_000, summary: "Review assigned", now: 1 }, tokenAdm);
    const completed = await postMachine(handler, "admin-crm", { type: "completeTask", id: "follow-up" }, tokenAdm);
    const flag = await postMachine(handler, "admin-crm", { type: "setFlag", activityId: "flag-set", account: walletA, flag: "review", note: "", admin: walletA, summary: "Review marked", now: 1 }, tokenAdm);
    const unflag = await postMachine(handler, "admin-crm", { type: "removeFlag", activityId: "flag-removed", account: walletA, flag: "review", admin: walletA, summary: "Review cleared", now: 1 }, tokenAdm);
    const segment = await postMachine(handler, "admin-crm", { type: "saveSegment", id: "segment-own", admin: walletA, name: "Review", definition: "flagged", now: 1 }, tokenAdm);
    const after = Date.now();
    const crm = Crm.parseState(await (await get(handler, "/api/machines/admin-crm", tokenAdm)).json());
    const deleted = await postMachine(handler, "admin-crm", { type: "deleteSegment", id: "segment-own", admin: walletB }, tokenAdm);
    const finished = Crm.parseState(await (await get(handler, "/api/machines/admin-crm", tokenAdm)).json());
    const serverTime = (time: number) => time >= before && time <= after;
    expect({
      support: [supportGrant.status, supportSuspend.status, supportNote.status, supportAdjust.status],
      finance: [financeGrant.status, financeAdjust.status],
      admin: [adminNote.status, task.status, completed.status, flag.status, unflag.status, segment.status, deleted.status],
      evidence: crm?.activities.filter(({ kind }) => kind !== "adjust").map(({ id, actor, time }) => ({ id, actor, serverTime: serverTime(time) })),
      tasks: crm?.tasks.map(({ creator, assignee, createdAt, doneAt }) => ({ creator, assignee, created: serverTime(createdAt), completed: serverTime(doneAt) })),
      segments: crm?.segments.map(({ admin, createdAt }) => ({ admin, created: serverTime(createdAt) })),
      remainingFlags: crm?.flags,
      remainingSegments: finished?.segments,
    }).toEqual({
      support: [403, 403, 403, 403], finance: [403, 200], admin: [200, 200, 200, 200, 200, 200, 200],
      evidence: ["note-2", "task-activity", "flag-set", "flag-removed"].map((id) => ({ id, actor: walletAdm, serverTime: true })),
      tasks: [{ creator: walletAdm, assignee: walletOp, created: true, completed: true }],
      segments: [{ admin: walletAdm, created: true }],
      remainingFlags: [], remainingSegments: [],
    });
  });

  // spec/app/support.md, "The customer can reply on their request"
  it("refuses a customer reply on another wallet's ticket", async () => {
    const handler = makeApp();
    const hostile = await post(handler, { type: "reply", id: "ticket-a", body: "intruder", now: 50 }, tokenB);
    const own = await post(handler, { type: "reply", id: "ticket-a", body: "more detail", now: 51 }, tokenA);
    const state = await (await get(handler, "/api/machines/support", tokenOp)).json() as { tickets: { replies: { author: string }[] }[] };
    expect({
      hostileStatus: hostile.status,
      ownStatus: own.status,
      replies: state.tickets[0]?.replies.length,
    }).toEqual({ hostileStatus: 403, ownStatus: 200, replies: 3 });
  });

  // spec/app/keys.md, "Story: Issue a key"
  it("lets only team owners and admins create project keys", async () => {
    const handler = makeApp();
    const inviteAdmin = await postMachine(handler, "teams", { type: "invite", teamId: "team-a", actor: walletA, wallet: walletB, role: "Admin", expiresAt: 1000, now: 1 }, tokenA);
    const acceptAdmin = await postMachine(handler, "teams", { type: "respond", teamId: "team-a", actor: walletB, accept: true, now: 2 }, tokenB);
    const inviteMember = await postMachine(handler, "teams", { type: "invite", teamId: "team-a", actor: walletA, wallet: walletFin, role: "Member", expiresAt: 1000, now: 3 }, tokenA);
    const acceptMember = await postMachine(handler, "teams", { type: "respond", teamId: "team-a", actor: walletFin, accept: true, now: 4 }, tokenFin);
    const member = await postMachine(handler, "workspace-keys", keyEvent({ id: "key-member", prefix: "sonnely_live_member", hash: "member-hash", project: "proj-a" }), tokenFin);
    const admin = await postMachine(handler, "workspace-keys", keyEvent({ id: "key-admin", prefix: "sonnely_live_admin", hash: "admin-hash", project: "proj-a" }), tokenB);
    const owner = await postMachine(handler, "workspace-keys", keyEvent({ id: "key-owner", prefix: "sonnely_live_owner", hash: "owner-hash", project: "proj-a" }), tokenA);
    expect({
      setup: [inviteAdmin.status, acceptAdmin.status, inviteMember.status, acceptMember.status],
      member: member.status,
      admin: admin.status,
      owner: owner.status,
    }).toEqual({ setup: [200, 200, 200, 200], member: 403, admin: 200, owner: 200 });
  });

  // spec/app/keys.md, "Story: Revoke a key"
  it("lets key owners and project team managers revoke project keys", async () => {
    const handler = makeApp();
    const inviteAdmin = await postMachine(handler, "teams", { type: "invite", teamId: "team-a", actor: walletA, wallet: walletB, role: "Admin", expiresAt: 1000, now: 1 }, tokenA);
    const acceptAdmin = await postMachine(handler, "teams", { type: "respond", teamId: "team-a", actor: walletB, accept: true, now: 2 }, tokenB);
    const selfKey = await postMachine(handler, "workspace-keys", keyEvent({ id: "key-self", prefix: "sonnely_live_self", hash: "self-hash", project: "proj-a" }), tokenB);
    const adminKey = await postMachine(handler, "workspace-keys", keyEvent({ id: "key-admin-controlled", prefix: "sonnely_live_adminctl", hash: "admin-controlled-hash", project: "proj-a" }), tokenB);
    const ownerKey = await postMachine(handler, "workspace-keys", keyEvent({ id: "key-owner-controlled", prefix: "sonnely_live_ownerctl", hash: "owner-controlled-hash", project: "proj-a" }), tokenA);
    const foreign = await postMachine(handler, "workspace-keys", { type: "revoke", id: "key-admin-controlled" }, tokenFin);
    const byOwner = await postMachine(handler, "workspace-keys", { type: "revoke", id: "key-admin-controlled" }, tokenA);
    const byAdmin = await postMachine(handler, "workspace-keys", { type: "revoke", id: "key-owner-controlled" }, tokenB);
    const bySelf = await postMachine(handler, "workspace-keys", { type: "revoke", id: "key-self" }, tokenB);
    const visible = await (await get(handler, "/api/machines/workspace-keys", tokenB)).json() as { keys: { id: string; status: string; project: string }[] };
    expect({
      setup: [inviteAdmin.status, acceptAdmin.status, selfKey.status, adminKey.status, ownerKey.status],
      revocation: [foreign.status, byOwner.status, byAdmin.status, bySelf.status],
      visible: visible.keys.map((key) => ({ id: key.id, status: key.status, project: key.project })),
    }).toEqual({
      setup: [200, 200, 200, 200, 200],
      revocation: [403, 200, 200, 200],
      visible: [
        { id: "key-b", status: "Active", project: "" },
        { id: "key-self", status: "Revoked", project: "proj-a" },
        { id: "key-admin-controlled", status: "Revoked", project: "proj-a" },
        { id: "key-owner-controlled", status: "Revoked", project: "proj-a" },
      ],
    });
  });

  // spec/app/teams.md, "Members can leave; an owner can remove anyone but an owner"
  it("revokes project keys when their creator is demoted or removed", async () => {
    const handler = makeApp();
    const inviteAdmin = await postMachine(handler, "teams", { type: "invite", teamId: "team-a", actor: walletA, wallet: walletB, role: "Admin", expiresAt: 1000, now: 1 }, tokenA);
    const acceptAdmin = await postMachine(handler, "teams", { type: "respond", teamId: "team-a", actor: walletB, accept: true, now: 2 }, tokenB);
    const workspaceKey = await postMachine(handler, "workspace-keys", keyEvent({ id: "key-workspace", prefix: "sonnely_live_workspace", hash: "workspace-hash", project: "" }), tokenB);
    const demotedKey = await postMachine(handler, "workspace-keys", keyEvent({ id: "key-demoted", prefix: "sonnely_live_demoted", hash: "demoted-hash", project: "proj-a" }), tokenB);
    const demote = await postMachine(handler, "teams", { type: "changeRole", teamId: "team-a", actor: walletA, wallet: walletB, role: "Member" }, tokenA);
    const afterDemotion = await (await get(handler, "/api/machines/workspace-keys", tokenB)).json() as { keys: { id: string; status: string }[] };
    const promote = await postMachine(handler, "teams", { type: "changeRole", teamId: "team-a", actor: walletA, wallet: walletB, role: "Admin" }, tokenA);
    const removedKey = await postMachine(handler, "workspace-keys", keyEvent({ id: "key-removed", prefix: "sonnely_live_removed", hash: "removed-hash", project: "proj-a" }), tokenB);
    const remove = await postMachine(handler, "teams", { type: "removeMember", teamId: "team-a", actor: walletA, wallet: walletB }, tokenA);
    const afterRemoval = await (await get(handler, "/api/machines/workspace-keys", tokenB)).json() as { keys: { id: string; status: string }[] };
    const statuses = (rows: { id: string; status: string }[]) => Object.fromEntries(rows.map((row) => [row.id, row.status]));
    expect({
      setup: [inviteAdmin.status, acceptAdmin.status, workspaceKey.status, demotedKey.status, demote.status, promote.status, removedKey.status, remove.status],
      afterDemotion: statuses(afterDemotion.keys),
      afterRemoval: statuses(afterRemoval.keys),
    }).toEqual({
      setup: [200, 200, 200, 200, 200, 200, 200, 200],
      afterDemotion: { "key-b": "Active", "key-workspace": "Active", "key-demoted": "Revoked" },
      afterRemoval: { "key-b": "Active", "key-workspace": "Active", "key-demoted": "Revoked", "key-removed": "Revoked" },
    });
  });

  // spec/app/keys.md, "Story: Issue a key"
  it("refuses a key scoped to another workspace's project", async () => {
    const handler = makeApp();
    const hostile = await postMachine(handler, "workspace-keys", keyEvent({ id: "key-hostile", prefix: "sonnely_live_hostile", hash: "hostile-hash", project: "proj-a" }), tokenB);
    const own = await postMachine(handler, "workspace-keys", keyEvent({ id: "key-own", prefix: "sonnely_live_ownproj", hash: "own-hash", project: "proj-a" }), tokenA);
    const unknown = await postMachine(handler, "workspace-keys", keyEvent({ id: "key-unknown", prefix: "sonnely_live_unknown", hash: "unknown-hash", project: "proj-missing" }), tokenA);
    expect({ hostile: hostile.status, own: own.status, unknown: unknown.status }).toEqual({ hostile: 403, own: 200, unknown: 403 });
  });

  // spec/app/admin/index.md, "Accounts are registered once"
  // spec/app/admin/index.md, "What the admin reads elsewhere"
  it("answers the admin overview with role-scoped projections", async () => {
    const handler = makeApp();
    const customer = await get(handler, "/api/admin/overview", tokenA);
    const finance = await get(handler, "/api/admin/overview", tokenFin);
    const support = await get(handler, "/api/admin/overview", tokenOp);
    const admin = await get(handler, "/api/admin/overview", tokenAdm);
    const scoped = await support.json() as {
      session: unknown; keys: unknown; billing: unknown; usage: unknown; teams: unknown; deposits: unknown; crm: unknown; activation?: unknown;
      support: { tickets: { id: string; replies: { visibility: string }[] }[] } | null;
      registry: { ops: { roster: { role: string }[] }; records: unknown[]; audit: unknown[] };
    };
    const joined = decodeAdminOverview(await admin.json());
    expect({
      customerStatus: customer.status,
      financeStatus: finance.status,
      supportStatus: support.status,
      adminStatus: admin.status,
      supportSession: scoped.session,
      supportKeys: scoped.keys,
      supportBilling: scoped.billing,
      supportUsage: scoped.usage,
      supportTeams: scoped.teams,
      supportDeposits: scoped.deposits,
      supportCrm: scoped.crm,
      supportActivation: "activation" in scoped,
      supportTickets: scoped.support?.tickets.map((row) => row.id),
      supportInternalReplies: scoped.support?.tickets[0]?.replies.map((row) => row.visibility),
      supportRoster: scoped.registry.ops.roster.map((row) => row.role).sort(),
      supportRecords: scoped.registry.records.length,
      supportAudit: scoped.registry.audit.length,
      keysBothWallets: joined.keys.keys.map(row => row.id).sort(),
      ledgerCoversA: joined.billing.entries.some(row => row.wallet === walletA),
      ticketsJoined: joined.support.tickets.map(row => row.id),
      adminSeesFinance: joined.registry.ops.roster.some(row => row.role === "Finance"),
      depositsJoined: joined.deposits.intents.some(row => row.reference === "ref-a"),
    }).toEqual({
      customerStatus: 403,
      financeStatus: 403,
      supportStatus: 200,
      adminStatus: 200,
      supportSession: null,
      supportKeys: null,
      supportBilling: null,
      supportUsage: null,
      supportTeams: null,
      supportDeposits: null,
      supportCrm: null,
      supportActivation: false,
      supportTickets: ["ticket-a"],
      supportInternalReplies: ["Internal", "Public"],
      supportRoster: ["Admin", "Support"],
      supportRecords: 0,
      supportAudit: 0,
      keysBothWallets: ["key-a", "key-b"],
      ledgerCoversA: true,
      ticketsJoined: ["ticket-a"],
      adminSeesFinance: true,
      depositsJoined: true,
    });
  });

  // spec/app/admin/operators.md, "Operator roles"
  it("limits admin registry machine reads and streams to administrators", async () => {
    const handler = makeApp();
    const tokens = [tokenA, tokenOp, tokenFin, tokenAdm];
    const reads = await Promise.all(tokens.map((token) => get(handler, "/api/machines/admin", token)));
    const streams = await Promise.all(tokens.map((token) => get(handler, "/api/machines/admin/stream", token)));
    for (const response of streams) await response.body?.cancel();
    expect({
      reads: reads.map((response) => response.status),
      streams: streams.map((response) => response.status),
    }).toEqual({ reads: [403, 403, 403, 200], streams: [403, 403, 403, 200] });
  });

  // spec/app/admin/operators.md, "Operator roles"; spec/app/admin/operators.md, "Only an operator can grant access"
  it("keeps the last administrator and withholds registry state after a permitted demotion", async () => {
    const handler = makeApp();
    const demote = () => postMachine(handler, "admin", { type: "grant", wallet: walletAdm, role: "Support", at: 1 }, tokenAdm);
    const refused = await demote();
    const added = await postMachine(handler, "admin", { type: "grant", wallet: walletFin, role: "Admin", at: 1 }, tokenAdm);
    const changed = await demote();
    const body = await changed.json() as { ok?: boolean; state?: unknown };
    expect({ refused: refused.status, added: added.status, status: changed.status, ok: body.ok, hasState: "state" in body }).toEqual({
      refused: 409, added: 200, status: 200, ok: true, hasState: false,
    });
  });

  // spec/app/admin/index.md, "Accounts are registered once"; spec/app/admin/index.md, "Every admin change checks the sender"
  it("registers a wallet the first time it is served and moderates it end to end", async () => {
    const handler = makeApp();
    await get(handler, "/api/machines/teams", tokenB);
    const seen = await (await get(handler, "/api/machines/admin", tokenAdm)).json() as { records: { id: string; status: string }[] };
    const before = Date.now();
    const granted = await postMachine(handler, "admin", { type: "grant", wallet: walletB, role: "Support", at: 1 }, tokenAdm);
    const registered = await postMachine(handler, "admin", { type: "register", id: "organization-audit", subject: "Org", at: 1 }, tokenAdm);
    const suspended = await postMachine(handler, "admin", { type: "suspend", id: walletB, at: 60 }, tokenAdm);
    const duringSuspension = await (await get(handler, "/api/machines/admin", tokenAdm)).json() as { records: { id: string; status: string }[] };
    const reinstated = await postMachine(handler, "admin", { type: "reinstate", id: walletB, at: 61 }, tokenAdm);
    const revoked = await postMachine(handler, "admin", { type: "revoke", wallet: walletB }, tokenAdm);
    const end = Date.now();
    const after = Admin.parseState(await (await get(handler, "/api/machines/admin", tokenAdm)).json());
    expect({
      registered: seen.records.some((row) => row.id === walletB && row.status === "Active"),
      auditWriteStatuses: [granted.status, registered.status, revoked.status],
      suspendStatus: suspended.status,
      during: duringSuspension.records.find((row) => row.id === walletB)?.status,
      reinstateStatus: reinstated.status,
      after: after?.records.find((row) => row.id === walletB)?.status,
      audit: after?.audit.map(({ act, actor, at }) => ({ act, actor, serverTime: at >= before && at <= end })),
    }).toEqual({
      registered: true, auditWriteStatuses: [200, 200, 200], suspendStatus: 200, during: "Suspended", reinstateStatus: 200, after: "Active",
      audit: ["operators.grant", "account.register", "account.suspend", "account.reinstate", "operators.revoke"].map((act) => ({ act, actor: walletAdm, serverTime: true })),
    });
  });

  function withDeadline<Value, Fallback>(read: () => Promise<Value>, ms: number, fallback: Fallback) {
    return Effect.runPromise(Effect.timeoutOrElse(Effect.promise(read), {
      duration: ms,
      orElse: () => Effect.succeed(fallback),
    }));
  }

  function readToEnd(reader: ReadableStreamDefaultReader<Uint8Array>, ms: number) {
    const collected: string[] = [];
    const decoder = new TextDecoder();
    const reading = async () => {
      for (;;) {
        const chunk = await reader.read();
        if (chunk.done) return "done";
        collected.push(decoder.decode(chunk.value, { stream: true }));
      }
    };
    return withDeadline(reading, ms, "timeout").then(outcome => ({ outcome, text: collected.join("") }));
  }

  // spec/app/admin/operators.md, "Operator roles"
  it("shows a finance operator their roster role in the operator stream", async () => {
    const handler = makeApp();
    const response = await get(handler, "/api/machines/stream", tokenFin);
    expect(response.status).toBe(200);
    if (!response.body) throw new Error("Expected the operator machine stream");
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let text = "";
    try {
      for (let index = 0; index < 8 && !text.includes('"machine":"admin"'); index += 1) {
        const next = await withDeadline(() => reader.read(), 5000, undefined);
        if (!next || next.done) break;
        text += decoder.decode(next.value, { stream: true });
      }
      const line = text.split("\n\n").find((frame) => frame.includes('"machine":"admin"'));
      expect({
        found: line !== undefined,
        financeListed: line?.includes(walletFin) ?? false,
        customerHidden: line?.includes(walletA) ?? true,
      }).toEqual({ found: true, financeListed: true, customerHidden: false });
    } finally {
      await reader.cancel();
    }
  });

  // spec/app/admin/operators.md, "Operator roles"; spec/app/admin/crm.md, "Customer profiles are keyed by wallet"
  it("scopes open machine streams by role and revokes support access live", async () => {
    const handler = makeApp();
    const other = await postMachine(handler, "admin-crm", {
      type: "saveProfile", wallet: walletA, name: "Customer A", username: "", joined: 1,
      onboarding: "pending", termsVersion: "", termsAcceptedAt: 0, inviter: "", now: 1,
    }, tokenA);
    const code = await postMachine(handler, "admin-referrals", { type: "issueCode", code: "customer-only-code", wallet: walletA }, tokenA);
    expect([other.status, code.status]).toEqual([200, 200]);
    const gatewayReads = await Promise.all([tokenA, tokenOp, tokenFin, tokenAdm].map((token) => get(handler, "/api/machines/gateway-requests", token)));
    const [response, supportResponse, supportGateway, adminGateway] = await Promise.all([
      get(handler, "/api/machines/stream", tokenOp),
      get(handler, "/api/machines/support/stream", tokenOp),
      get(handler, "/api/machines/gateway-requests/stream", tokenOp),
      get(handler, "/api/machines/gateway-requests/stream", tokenAdm),
    ]);
    expect([response.status, supportResponse.status, supportGateway.status, adminGateway.status]).toEqual([200, 200, 403, 200]);
    if (!response.body || !supportResponse.body || !adminGateway.body) throw new Error("Expected the role-readable machine streams");
    const reader = response.body.getReader();
    const supportReader = supportResponse.body.getReader();
    const adminGatewayReader = adminGateway.body.getReader();
    const frame = Schema.decodeUnknownOption(Schema.Struct({
      machine: Schema.Literals(["admin", "admin-crm", "admin-referrals"]), state: Schema.Unknown,
    }));
    const decoder = new TextDecoder();
    let remaining = "";
    const snapshots = async (count = 3) => {
      const found = new Map<string, unknown>();
      while (found.size < count) {
        const next = await reader.read();
        if (next.done) break;
        remaining += decoder.decode(next.value, { stream: true });
        const lines = remaining.split("\n\n");
        remaining = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const parsed = frame(JSON.parse(line.slice(6)) as unknown);
          if (parsed._tag === "Some") found.set(parsed.value.machine, parsed.value.state);
        }
      }
      return found;
    };
    try {
      const [scoped, fullSupport, fullGateway] = await Promise.all([
        withDeadline(snapshots, 5000, undefined),
        withDeadline(() => supportReader.read(), 5000, undefined),
        withDeadline(() => adminGatewayReader.read(), 5000, undefined),
      ]);
      const revoked = await postMachine(handler, "admin", { type: "revoke", wallet: walletOp, at: 2 }, tokenAdm);
      const scopedSupport = await withDeadline(() => supportReader.read(), 5000, undefined);
      const scopedRegistry = scoped?.get("admin") as { ops: { roster: { wallet: string; role: string }[] }; records: unknown[]; audit: unknown[] } | null | undefined;
      expect({
        gatewayReads: gatewayReads.map((gateway) => gateway.status),
        adminRegistryScoped: scopedRegistry != null
          ? {
            roster: scopedRegistry.ops.roster.map((row) => ({ wallet: row.wallet, role: row.role })),
            records: scopedRegistry.records.length,
            audit: scopedRegistry.audit.length,
          }
          : null,
        profileHidden: JSON.stringify(scoped?.get("admin-crm"))?.includes("Customer A") === false,
        codeHidden: JSON.stringify(scoped?.get("admin-referrals"))?.includes("customer-only-code") === false,
        supportSeesInternal: fullSupport?.value !== undefined && new TextDecoder().decode(fullSupport.value).includes("internal note"),
        adminReadsGateway: fullGateway?.value !== undefined && new TextDecoder().decode(fullGateway.value).startsWith("data: "),
        revokedStatus: revoked.status,
        scopedSupport: scopedSupport?.value === undefined ? undefined : new TextDecoder().decode(scopedSupport.value),
      }).toEqual({
        gatewayReads: [403, 403, 403, 200],
        adminRegistryScoped: { roster: [{ wallet: walletOp, role: "Support" }], records: 0, audit: 0 },
        profileHidden: true,
        codeHidden: true,
        supportSeesInternal: true,
        adminReadsGateway: true,
        revokedStatus: 200,
        scopedSupport: 'data: {"tickets":[]}\n\n',
      });
    } finally {
      await Promise.all([reader.cancel(), supportReader.cancel(), adminGatewayReader.cancel()]);
    }
  }, 15_000);

  // spec/app/session.md, "Only an active session can sign out"
  it("terminates a wallet's machine stream when its session signs out", async () => {
    const handler = makeApp();
    const stream = await get(handler, "/api/machines/console__chat/stream", tokenA);
    expect(stream.status).toBe(200);
    const reader = stream.body!.getReader();
    const first = await withDeadline(() => reader.read(), 5000, null);
    const opening = first && !first.done ? new TextDecoder().decode(first.value) : "";
    await handler(new Request("http://localhost/api/session/signout", {
      method: "POST",
      headers: { cookie: "sonnely_session=" + tokenA },
    }));
    const rest = await readToEnd(reader, 5000);
    expect({
      openedLive: opening.includes("secret prompt"),
      outcome: rest.outcome,
      deliveredAfterSignOut: rest.text,
    }).toEqual({ openedLive: true, outcome: "done", deliveredAfterSignOut: "" });
  }, 15_000);

  // spec/app/admin/index.md, "An administrator approves account security actions"; spec/app/session.md, "A reset ends the target wallet's sessions present at approval"
  it("audits an administrator reset and ends the target wallet’s sessions and open streams", async () => {
    const handler = makeApp();
    await get(handler, "/api/machines/teams", tokenA);
    const reset = (token: string, account: string = walletA) => handler(new Request("http://localhost/api/admin/reset-sessions", {
      method: "POST",
      headers: { cookie: "sonnely_session=" + token, "content-type": "application/json" },
      body: JSON.stringify({ account }),
    }));
    const unauthorized = await reset(tokenOp);
    const stale = await reset(tokenAdmOld);
    const unregistered = await reset(tokenAdm, walletB);
    const activeStreams = await Promise.all([
      ["console__chat", "secret prompt"],
      ["billing-ledger", "deposit-a"],
      ["billing-deposits", "ref-a"],
      ["support", "public reply"],
    ].map(async ([machine, expected]) => {
      const response = await get(handler, `/api/machines/${machine}/stream`, tokenA);
      if (!response.body) throw new Error(`Expected the ${machine} stream`);
      return { machine, expected, status: response.status, reader: response.body.getReader() };
    }));
    try {
      const opening = await Promise.all(activeStreams.map(async ({ machine, expected, status, reader }) => {
        const first = await withDeadline(() => reader.read(), 5000, undefined);
        return { machine, status, openedLive: first?.value !== undefined && new TextDecoder().decode(first.value).includes(expected) };
      }));
      const allowed = await reset(tokenAdm);
      const closed = await Promise.all(activeStreams.map(({ reader }) => readToEnd(reader, 5000)));
      const sessions = await Promise.all(
        [tokenA, tokenAOther, tokenB, tokenAdm].map(async token =>
          decodeSessionTag(await (await get(handler, "/api/session", token)).json()).tag),
      );
      const registry = await (await get(handler, "/api/machines/admin", tokenAdm)).json() as Admin.Registry;
      const approvals = registry.audit.filter((entry) => entry.act === "account.reset-sessions");
      expect({
        responses: [unauthorized.status, stale.status, unregistered.status, allowed.status],
        streams: opening.map((stream, index) => ({ ...stream, ...closed[index] })),
        sessions,
        approvals: approvals.map(({ actor, target }) => ({ actor, target })),
      }).toEqual({
        responses: [403, 403, 403, 200],
        streams: ["console__chat", "billing-ledger", "billing-deposits", "support"].map(machine =>
          ({ machine, status: 200, openedLive: true, outcome: "done", text: "" })),
        sessions: ["SignedOut", "SignedOut", "SignedIn", "SignedIn"],
        approvals: [{ actor: walletAdm, target: walletA }],
      });
    } finally {
      await Promise.all(activeStreams.map(({ reader }) => reader.cancel()));
    }
  }, 15_000);

  // spec/app/session.md, "Expiry closes open challenges and active sessions"
  it("ends delivery on a stream whose session expires while open", async () => {
    const lifetime = 900;
    const { handler } = makeAppWithDir(false, [], lifetime);
    const expiresBy = Date.now() + lifetime;
    const stream = await get(handler, "/api/machines/stream", tokenA);
    expect(stream.status).toBe(200);
    const reader = stream.body!.getReader();
    const first = await withDeadline(() => reader.read(), 5000, null);
    const opening = first && !first.done ? new TextDecoder().decode(first.value) : "";
    await vi.waitUntil(() => Date.now() >= expiresBy, { timeout: 5000 });
    await postMachine(handler, "teams", { type: "createTeam", id: "team-b-expiry", name: "B expiry team", actor: walletB, now: 70 }, tokenB);
    const rest = await readToEnd(reader, 5000);
    expect({
      openedLive: opening.includes("data: "),
      outcome: rest.outcome,
      leak: rest.text.includes("team-b-expiry"),
    }).toEqual({ openedLive: true, outcome: "done", leak: false });
  }, 15_000);
});
