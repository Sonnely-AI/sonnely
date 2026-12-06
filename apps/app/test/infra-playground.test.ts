// spec/app/console/chat.md, "Story: Converse with a model"
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ConfigProvider, Layer, Scheduler } from "effect";
import { FetchHttpClient, HttpRouter, HttpServer } from "effect/http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import * as Session from "../gen/app__session.effect.vibe";
import * as Admin from "../gen/app__admin.effect.vibe";
import * as Ledger from "../gen/app__billing__ledger.effect.vibe";
import * as WorkspaceKeys from "../gen/app__keys.effect.vibe";
import * as Reconciliation from "../gen/app__billing.effect.vibe";
import * as Requests from "../gen/app__gateway__requests.effect.vibe";
import * as Crm from "../gen/app__admin__crm.effect.vibe";
import * as Referrals from "../gen/app__admin__referrals.effect.vibe";
import * as Teams from "../gen/app__teams.effect.vibe";
import * as Usage from "../gen/app__usage.effect.vibe";
import { apiErrorMediaType } from "../src/api-error-format.ts";
import { consoleApi } from "../src/api/console.vibe";
import { consumerVideoApi } from "../src/api/consumer/video.vibe";
import { consumerGalleryApi } from "../src/api/consumer/gallery.vibe";
import { heldReviewApi, reviewLock } from "../src/api/billing/reviews.vibe";
import { fleetLive } from "../src/fleet.vibe";
import { sessionDigest } from "../src/api/session/signin.ts";
import { store } from "../src/serve.vibe";
import { termsRequiredMessage } from "../src/api/terms.vibe";

const wallet = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";
const token = "playground-session-token";
const anotherWallet = "11111111111111111111111111111112";
const anotherToken = "another-playground-session-token";
const renewedToken = "renewed-playground-session-token";
const chatModel = "deepseek-ai/DeepSeek-V4.1-Flash-1017";
const cleanups: Array<() => void | Promise<void>> = [];

function writeAcceptedTerms(dir: string) {
  writeFileSync(join(dir, "playground-crm"), JSON.stringify({
    ...Crm.initial,
    profiles: [wallet, anotherWallet].map((address) => ({
      wallet: address,
      name: "",
      username: "",
      joined: 1,
      onboarding: "later",
      termsVersion: Crm.termsVersion,
      termsAcceptedAt: 1,
      inviter: "",
      updatedAt: 1,
    })),
  }));
}

function prepareApp(seed?: (dir: string) => void) {
  const dir = mkdtempSync(join(process.cwd(), ".tmp-playground-"));
  cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "session"), JSON.stringify({
    challenges: [],
    logins: [
      { digest: sessionDigest(token), nonce: "nonce", wallet, createdAt: 1, expiresAt: Date.now() + 60_000, state: "LoginActive" },
      { digest: sessionDigest(anotherToken), nonce: "second-nonce", wallet: anotherWallet, createdAt: Date.now(), expiresAt: Date.now() + 60_000, state: "LoginActive" },
      { digest: sessionDigest(renewedToken), nonce: "renewed-nonce", wallet, createdAt: Date.now(), expiresAt: Date.now() + 60_000, state: "LoginActive" },
    ],
  }));
  writeAcceptedTerms(dir);
  seed?.(dir);
  return dir;
}

function openApp(dir: string, providerFetch: typeof fetch = globalThis.fetch) {
  const scheduler = Layer.succeed(Scheduler.Scheduler, new Scheduler.MixedScheduler("sync"));
  const state = Layer.provideMerge(
    Layer.mergeAll(
      Session.stored("session"),
      WorkspaceKeys.stored("playground-keys"),
      Teams.stored("playground-teams"),
      Ledger.stored("playground-ledger"),
      Usage.stored("playground-usage"),
      Reconciliation.stored("billing-provider-reconciliation"),
      reviewLock,
      Requests.stored("playground-requests"),
      Admin.stored("playground-admin"),
      Crm.stored("playground-crm"),
      Referrals.stored("playground-referrals"),
      fleetLive,
    ),
    Layer.merge(store(dir), Layer.succeed(FetchHttpClient.Fetch, providerFetch)),
  );
  const appLayer = Layer.provideMerge(Layer.mergeAll(consoleApi, consumerVideoApi, consumerGalleryApi, heldReviewApi), state).pipe(
    Layer.provide(HttpServer.layerServices),
    Layer.provideMerge(scheduler),
    Layer.provideMerge(ConfigProvider.layer(ConfigProvider.fromEnv())),
  );
  return HttpRouter.toWebHandler(appLayer);
}

function makeApp(seed?: (dir: string) => void) {
  const app = openApp(prepareApp(seed));
  cleanups.push(() => app.dispose());
  return app.handler;
}

function postEmbeddings(handler: (request: Request) => Promise<Response>) {
  return handler(new Request("http://localhost/api/console/playground/embeddings", {
    method: "POST",
    headers: { "content-type": "application/json", cookie: "sonnely_session=" + token },
    body: JSON.stringify({ model: "Qwen/Qwen3-Embedding-0.6B", input: "hello" }),
  }));
}

function seedPlainChat(dir: string, plain: boolean) {
  writeFileSync(join(dir, encodeURIComponent("console:" + wallet)), JSON.stringify({ name: "", username: "", theme: "Dark", plain }));
  writeFileSync(join(dir, encodeURIComponent("console__chat:" + wallet)), JSON.stringify({
    threads: [{ id: "thread-plain", model: chatModel, messages: [{ role: "User", content: "hello", model: chatModel }] }],
    active: "thread-plain",
    model: chatModel,
  }));
  writeFileSync(join(dir, "playground-ledger"), JSON.stringify({
    balance: 100_000,
    entries: [{ wallet, kind: "Credit", detail: "seed", amount: 100_000 }],
  }));
}

function postChat(handler: (request: Request) => Promise<Response>) {
  return handler(new Request("http://localhost/api/console/chat/stream", {
    method: "POST",
    headers: { "content-type": "application/json", cookie: "sonnely_session=" + token, "x-sonnely-chat-session": sessionDigest(token) },
    body: JSON.stringify({ id: "thread-plain", model: chatModel }),
  }));
}

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  delete process.env.NEAR_AI_API_KEY;
  delete process.env.NODE_ENV;
});

describe("playground inference honesty", () => {
  it("refuses console inference until the current terms are accepted", async () => {
    const refusedHandler = makeApp((dir) => {
      seedPlainChat(dir, true);
      writeFileSync(join(dir, "playground-crm"), JSON.stringify({ ...Crm.initial }));
    });
    const refused = await postChat(refusedHandler);
    const refusal = await refused.json() as { error?: string };
    expect({ status: refused.status, error: refusal.error }).toEqual({ status: 403, error: termsRequiredMessage });

    const acceptedHandler = makeApp((dir) => seedPlainChat(dir, true));
    const accepted = await postChat(acceptedHandler);
    const body = await accepted.text();
    expect({ status: accepted.status, served: body.includes("data:") }).toEqual({ status: 200, served: true });
  });

  it("serves the deterministic staged answer outside production", async () => {
    const handler = makeApp();
    const response = await postEmbeddings(handler);
    const body = await response.json() as { object?: string };
    expect({ status: response.status, provider: response.headers.get("x-sonnely-provider"), object: body.object }).toEqual({
      status: 200,
      provider: "staging",
      object: "list",
    });
  });

  it("refuses honestly in production instead of fake-serving unmetered output", async () => {
    process.env.NODE_ENV = "production";
    const handler = makeApp();
    const response = await postEmbeddings(handler);
    const body = await response.text();
    expect({
      status: response.status,
      provider: response.headers.get("x-sonnely-provider"),
      staged: body.includes("deterministic output"),
    }).toEqual({
      status: 503,
      provider: null,
      staged: false,
    });
  });

  it("prepends the plain-writing instruction only when the workspace chooses it (spec/app/console/index.md, \"The plain-writing choice toggles\")", async () => {
    process.env.NEAR_AI_API_KEY = "test-provider-key";
    type CapturedChat = { stream?: boolean; messages: { role: string; content: string }[] };
    const calls: CapturedChat[] = [];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const payload = await new Request(input, init).json() as CapturedChat;
      calls.push(payload);
      if (payload.stream === true) {
        const sse = [
          `data: ${JSON.stringify({ id: "plain-stream", object: "chat.completion.chunk", created: 1, model: chatModel, choices: [{ index: 0, delta: { content: "hi" }, finish_reason: null }] })}\n\n`,
          `data: ${JSON.stringify({ id: "plain-stream", object: "chat.completion.chunk", created: 1, model: chatModel, choices: [], usage: { prompt_tokens: 3, completion_tokens: 1, total_tokens: 4 } })}\n\n`,
          "data: [DONE]\n\n",
        ].join("");
        return Promise.resolve(new Response(sse, { status: 200, headers: { "content-type": "text/event-stream", "inference-id": crypto.randomUUID() } }));
      }
      return Promise.resolve(new Response(JSON.stringify({
        id: "plain-reply",
        object: "chat.completion",
        created: 1,
        model: chatModel,
        choices: [{ index: 0, message: { role: "assistant", content: "hi" }, finish_reason: "stop" }],
        usage: { prompt_tokens: 3, completion_tokens: 1, total_tokens: 4 },
      }), { status: 200, headers: { "content-type": "application/json", "inference-id": crypto.randomUUID() } }));
    });
    const observations = [];
    for (const plain of [true, false]) {
      const handler = makeApp((dir) => seedPlainChat(dir, plain));
      calls.length = 0;
      const response = await postChat(handler);
      await response.text();
      const sent = calls[0]?.messages ?? [];
      observations.push({ plain, status: response.status, stream: calls[0]?.stream, first: sent[0], count: sent.length });
    }
    const system = { role: "system", content: "Answer in concise, clear language." };
    const user = { role: "user", content: "hello" };
    expect(observations).toEqual([
      { plain: true, status: 200, stream: true, first: system, count: 2 },
      { plain: false, status: 200, stream: true, first: user, count: 1 },
    ]);
  });

  // spec/app/console/index.md, "The chat-history choice toggles"
  it("answers an inline conversation without the machine keeping any of it", async () => {
    process.env.NEAR_AI_API_KEY = "test-provider-key";
    const calls: { messages?: { role: string; content: string }[] }[] = [];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const payload = await new Request(input, init).json() as { messages?: { role: string; content: string }[] };
      calls.push(payload);
      const sse = [
        `data: ${JSON.stringify({ id: "eph-stream", object: "chat.completion.chunk", created: 1, model: chatModel, choices: [{ index: 0, delta: { content: "hi" }, finish_reason: null }] })}\n\n`,
        `data: ${JSON.stringify({ id: "eph-stream", object: "chat.completion.chunk", created: 1, model: chatModel, choices: [], usage: { prompt_tokens: 3, completion_tokens: 1, total_tokens: 4 } })}\n\n`,
        "data: [DONE]\n\n",
      ].join("");
      return Promise.resolve(new Response(sse, { status: 200, headers: { "content-type": "text/event-stream", "inference-id": crypto.randomUUID() } }));
    });
    const handler = makeApp((dir) => {
      writeFileSync(join(dir, "playground-ledger"), JSON.stringify({
        balance: 100_000,
        entries: [{ wallet, kind: "Credit", detail: "seed", amount: 100_000 }],
      }));
    });
    const inline = [
      { role: "user", content: "first ephemeral question" },
      { role: "assistant", content: "first ephemeral answer" },
      { role: "user", content: "follow-up question" },
    ];
    const requestChat = (digest?: string) => handler(new Request("http://localhost/api/console/chat/stream", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: "sonnely_session=" + token, ...(digest ? { "x-sonnely-chat-session": digest } : {}) },
      body: JSON.stringify({ id: "ephemeral-thread", model: chatModel, messages: inline }),
    }));
    const stale = await requestChat(sessionDigest("different-login"));
    const missing = await requestChat();
    const response = await requestChat(sessionDigest(token));
    await response.text();
    const machine = await handler(new Request("http://localhost/api/machines/console__chat", {
      headers: { cookie: "sonnely_session=" + token },
    }));
    const state = await machine.json() as { threads: unknown[] };
    const sent = calls[0]?.messages ?? [];
    expect({
      status: response.status,
      refused: [stale.status, missing.status],
      calls: calls.length,
      forwarded: sent.filter((message) => message.role !== "system"),
      keptThreads: state.threads.length,
    }).toEqual({
      status: 200,
      refused: [409, 409],
      calls: 1,
      forwarded: inline,
      keptThreads: 0,
    });
  });

  it("refuses a malformed inline conversation instead of guessing at it", async () => {
    process.env.NEAR_AI_API_KEY = "test-provider-key";
    const handler = makeApp();
    const post = (body: unknown) => handler(new Request("http://localhost/api/console/chat/stream", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: "sonnely_session=" + token, "x-sonnely-chat-session": sessionDigest(token) },
      body: JSON.stringify(body),
    }));
    const wrongId = await post({ id: 123, model: chatModel });
    const malformed = await post({ id: "ephemeral-thread", model: chatModel, messages: [{ role: "user", content: "" }] });
    const unanswered = await post({
      id: "ephemeral-thread", model: chatModel,
      messages: [{ role: "user", content: "hi" }, { role: "assistant", content: "answered" }],
    });
    expect({
      status: [wrongId.status, malformed.status, unanswered.status],
      body: await Promise.all([wrongId.json(), malformed.json(), unanswered.json()]),
    }).toEqual({
      status: [400, 400, 409],
      body: [
        { error: "send {id, model}" },
        { error: "send well-formed messages" },
        { error: "There is no pending user message to answer." },
      ],
    });
  });
});

const videoPath = "/api/consumer/video";
const ageResponse = z.strictObject({ status: z.enum(["required", "confirmed"]) });
const offeredVideoModels = [
  { id: "seahorse-480p", name: "Seahorse 480p", price: 0.944, charge: 1_038_400 },
  { id: "seahorse-720p", name: "Seahorse 720p", price: 1.3864, charge: 1_525_040 },
  { id: "seahorse-1080p", name: "Seahorse 1080p", price: 2.7139, charge: 2_985_290 },
] as const;
const [defaultVideoModel, selectedVideoModel] = offeredVideoModels;
const selectedClip = { seconds: 8, price: 2.2183, charge: 2_440_130 };
const directSeedanceModel = { id: "seedance2.0-fast", price: 0.1 };
const clip = new Uint8Array([0, 0, 0, 24, ...new TextEncoder().encode("ftypisom"), 0, 0, 2, 0, ...new TextEncoder().encode("isomiso2")]);
const acceptedPrice = defaultVideoModel.charge;
const fundedBalance = 5_000_000;
const videoPrompt = "A paper boat drifting across a sunlit stream";
const nuretaModelsUrl = "https://developer.nureta.ai/api/v3/models";
const nuretaTasksUrl = "https://developer.nureta.ai/api/v3/contents/generations/tasks";
const nuretaMediaOrigin = "https://media.nureta.test";
const signedClipUrl = nuretaMediaOrigin + "/signed/clip?signature=test";
const nuretaKey = "test-nureta-key";
const nuretaAuthorization = "Bearer " + nuretaKey;
const nuretaQuoteCall = { url: nuretaModelsUrl, method: "GET", authorization: null };
const nuretaCreateCall = {
  url: nuretaTasksUrl,
  method: "POST",
  authorization: nuretaAuthorization,
  body: { model: defaultVideoModel.id, content: [{ type: "text", text: videoPrompt }], duration: 5, ratio: "16:9" },
};
const videoAvailability = z.strictObject({
  available: z.boolean(),
  models: z.array(z.strictObject({ id: z.string(), name: z.string() })),
  durations: z.array(z.number()),
});
const videoQuote = z.strictObject({ maxCharge: z.number(), model: z.string().optional(), seconds: z.number().optional() });
const videoState = z.strictObject({
  ref: z.string(),
  stage: z.enum(["pending", "ready", "review", "failed", "expired"]),
  charge: z.number().optional(),
  startedAt: z.number().optional(),
});

const heldCreditQueue = z.object({
  held: z.array(z.object({
    id: z.string(), wallet: z.string(), model: z.string().optional(), created: z.number(), cost: z.number(),
    status: z.enum(["pending", "unreported"]), providerRequest: z.string().optional(),
    kind: z.enum(["usage", "video"]), videoRef: z.string().optional(),
  })),
});

async function heldRows(handler: (request: Request) => Promise<Response>) {
  const response = await handler(playgroundRequest("/api/admin/held-credit", { session: anotherToken }));
  expect(response.status).toBe(200);
  return heldCreditQueue.parse(await response.json()).held.map(({ created: _created, ...row }) => row);
}

type RequestOptions = { session?: string; body?: unknown; range?: string; idempotencyKey?: string; chatDigest?: string; bearer?: string };

function playgroundRequest(path: string, { session = token, body, range, idempotencyKey, chatDigest, bearer }: RequestOptions = {}) {
  const headers = new Headers();
  if (session) headers.set("cookie", "sonnely_session=" + session);
  if (bearer !== undefined) headers.set("authorization", "Bearer " + bearer);
  if (body !== undefined) headers.set("content-type", "application/json");
  if (range !== undefined) headers.set("range", range);
  if (idempotencyKey !== undefined) headers.set("idempotency-key", idempotencyKey);
  if (chatDigest !== undefined) headers.set("x-sonnely-chat-session", chatDigest);
  return new Request("http://localhost" + path, {
    method: body === undefined ? "GET" : "POST",
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

function videoRequest(handler: (request: Request) => Promise<Response>, path = "", options?: RequestOptions) {
  return handler(playgroundRequest(videoPath + path, options));
}

const galleryPath = "/api/consumer/gallery";
const galleryEntries = z.object({ entries: z.array(z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("image"), ref: z.string(), startedAt: z.number(), expiresAt: z.number(), format: z.string() }),
  z.strictObject({ kind: z.literal("video"), ref: z.string(), startedAt: z.number(), expiresAt: z.number() }),
])) });

async function gallery(handler: (request: Request) => Promise<Response>, session = token) {
  const response = await handler(playgroundRequest(galleryPath, { session }));
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  return galleryEntries.parse(await response.json()).entries;
}

function clearHistory(handler: (request: Request) => Promise<Response>) {
  return handler(playgroundRequest("/api/machines/console__chat", { body: { type: "clearAll" }, chatDigest: sessionDigest(token) }));
}

function seedPlaygroundCredit(dir: string) {
  writeFileSync(join(dir, "playground-ledger"), JSON.stringify({
    balance: fundedBalance,
    entries: [{ wallet, kind: "Credit", detail: "seed", amount: fundedBalance }],
  }));
  writeAcceptedTerms(dir);
}

function seedPlaygroundCreditAndAdmin(dir: string) {
  seedPlaygroundCredit(dir);
  writeFileSync(join(dir, "playground-admin"), JSON.stringify({
    ...Admin.initial,
    ops: { roster: [{ wallet: anotherWallet, role: "Admin" }] },
  }));
}

function readPlaygroundLedger(dir: string) {
  const ledger = Ledger.parseState(JSON.parse(readFileSync(join(dir, "playground-ledger"), "utf8")));
  if (!ledger) throw new Error("Playground journey could not read its credit ledger");
  return {
    balance: ledger.balance,
    entries: ledger.entries.filter(({ kind }) => kind !== "Credit").map(({ wallet, kind, amount }) => ({ wallet, kind, amount })),
  };
}

it('charges one wallet, honors its accepted price, and reopens its image (spec/app/gateway/requests.md, "Story: Serve a metered completion"; spec/app/nav.md, "Story: Reopen my generated media")', async () => {
  vi.stubEnv("NEAR_AI_API_KEY", "test-provider-key");
  const model = "black-forest-labs/FLUX.2-klein-4B";
  const prompt = "A paper boat crossing a sunlit stream";
  const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  const output = { created: 1, data: [{ b64_json: png }] };
  const calls: unknown[] = [];
  const dir = prepareApp(seedPlaygroundCredit);
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const payload: unknown = await request.json();
    calls.push([request.url, request.method, request.headers.get("authorization"), payload]);
    return Response.json(output);
  });
  const app = openApp(dir);
  cleanups.push(() => app.dispose());
  const path = "/api/console/playground/images/generations";
  const price = 13_200;
  const body = { model, prompt, max_cost_microusd: price };
  const idempotencyKey = "image-wallet-journey";
  const accepted = await app.handler(playgroundRequest(path, { body, idempotencyKey }));
  const replay = await app.handler(playgroundRequest(path, { body, idempotencyKey }));
  const capped = await app.handler(playgroundRequest(path, { body: { ...body, max_cost_microusd: price - 1 } }));
  const anonymous = await app.handler(playgroundRequest(path, { body, session: "" }));
  const requestId = accepted.headers.get("x-sonnely-request-id");
  expect({
    result: [accepted.status, accepted.headers.get("x-sonnely-provider"), accepted.headers.get("cache-control"), await accepted.json()],
    hasRequestId: Boolean(requestId),
    replay: [replay.status, replay.headers.get("x-sonnely-request-id")],
    denials: [capped.status, anonymous.status],
    upstream: calls,
    ledger: readPlaygroundLedger(dir),
  }).toEqual({
    result: [200, "near-ai", "no-store", { ...output, model, sonnely_request_id: requestId, sonnely_provider: "near-ai" }],
    hasRequestId: true,
    replay: [409, requestId],
    denials: [400, 401],
    upstream: [["https://cloud-api.near.ai/v1/images/generations", "POST", "Bearer test-provider-key", { model, prompt }]],
    ledger: {
      balance: fundedBalance - price,
      entries: [
        { wallet, kind: "Reserve", amount: price },
        { wallet, kind: "Release", amount: price },
        { wallet, kind: "Charge", amount: price },
      ],
    },
  });
  const entries = await gallery(app.handler);
  const image = entries[0];
  if (image?.kind !== "image") throw new Error("The generated image is missing from the gallery");
  expect(entries.map(({ kind, ref, startedAt, expiresAt }) => [kind, ref, startedAt > 0, expiresAt > startedAt])).toEqual([["image", requestId, true, true]]);
  const imagePath = galleryPath + "/images/" + [image.ref, image.startedAt, image.expiresAt, image.format].join("/");
  const imageResponse = await app.handler(playgroundRequest(imagePath));
  const previewPath = galleryPath + "/preview/" + image.ref;
  const preview = await app.handler(playgroundRequest(previewPath));
  expect({
    owner: [imageResponse.status, imageResponse.headers.get("content-type"), imageResponse.headers.get("cache-control"),
      Buffer.from(await imageResponse.arrayBuffer()).toString("base64")],
    preview: [preview.status, preview.headers.get("cache-control"), await preview.json()],
    anotherWallet: await gallery(app.handler, anotherToken),
    denied: await Promise.all([
      app.handler(playgroundRequest(galleryPath, { session: "" })),
      app.handler(playgroundRequest(imagePath, { session: "" })),
      app.handler(playgroundRequest(imagePath, { session: anotherToken })),
      app.handler(playgroundRequest(imagePath.replace(String(image.expiresAt), String(image.expiresAt + 1)))),
      app.handler(playgroundRequest(previewPath, { session: "" })),
      app.handler(playgroundRequest(previewPath, { session: anotherToken })),
    ]).then((responses) => responses.map(({ status }) => status)),
  }).toEqual({
    owner: [200, "image/png", "private, no-store", png],
    preview: [200, "private, no-store", { details: { prompt, model } }],
    anotherWallet: [],
    denied: [401, 401, 404, 404, 401, 404],
  });

  const setHistory = async (enabled: boolean) => {
    const changed = await app.handler(playgroundRequest("/api/machines/console", { body: { type: "setHistory", on: enabled } }));
    expect(changed.status).toBe(200);
  };
  await setHistory(false);
  const privateRequest = await app.handler(playgroundRequest(path, { body, idempotencyKey: "image-without-history" }));
  expect([privateRequest.status, await gallery(app.handler), (await app.handler(playgroundRequest(previewPath))).status]).toEqual([200, [], 404]);
  await setHistory(true);
  expect(await gallery(app.handler)).toEqual(entries);

  const now = Date.now();
  const older = "image-from-before-previews";
  const expired = "image-that-already-expired";
  for (const [ref, expiresAt] of [[older, now + 60_000], [expired, now - 1]] as const) {
    const key = ["consumer-gallery/image", wallet, ref, now - 120_000, expiresAt, "png"].join("/");
    writeFileSync(join(dir, encodeURIComponent(key)), Buffer.from(png, "base64"));
  }
  const previousPreview = await app.handler(playgroundRequest(galleryPath + "/preview/" + older));
  const expiredPreview = await app.handler(playgroundRequest(galleryPath + "/preview/" + expired));
  expect([previousPreview.status, await previousPreview.json(), expiredPreview.status]).toEqual([200, { details: null }, 404]);

  expect((await clearHistory(app.handler)).status).toBe(200);
  expect([
    await gallery(app.handler),
    (await app.handler(playgroundRequest(imagePath))).status,
    (await app.handler(playgroundRequest(previewPath))).status,
  ]).toEqual([[], 404, 404]);
});

async function confirmVideoAge(handler: (request: Request) => Promise<Response>, session = token) {
  const response = await videoRequest(handler, "/age", { session, body: { confirmed: true } });
  expect([response.status, ageResponse.parse(await response.json())]).toEqual([200, { status: "confirmed" }]);
}

type VideoProviderCall = { url: string; method: string; authorization: string | null; body?: unknown };
type VideoProviderResult =
  | { status: "running" }
  | { status: "failed" }
  | { status: "succeeded"; videoUrl: string };

function stubVideoProvider({ ambiguousSubmission = false, rejectSubmission = false, result = { status: "running" } }: {
  ambiguousSubmission?: boolean;
  rejectSubmission?: boolean;
  result?: VideoProviderResult;
} = {}) {
  const id = "cgt-20261130-video-test";
  const taskUrl = nuretaTasksUrl + "/" + id;
  const catalog = [...offeredVideoModels, directSeedanceModel].map(({ id, price }) => {
    const prices: Record<string, number> = { "5": price };
    if (id === selectedVideoModel.id) prices[selectedClip.seconds] = selectedClip.price;
    return { id, prices };
  });
  let usage: { price_usd: number } = { price_usd: defaultVideoModel.price };
  const calls: VideoProviderCall[] = [];
  const fetch: typeof globalThis.fetch = async (input, init) => {
    const request = new Request(input, init);
    const { url, method } = request;
    const body: unknown = method === "POST" ? await request.json() : undefined;
    calls.push({
      url,
      method,
      authorization: request.headers.get("authorization"),
      ...(body === undefined ? {} : { body }),
    });
    if (url === nuretaModelsUrl && method === "GET") {
      return Response.json({ models: catalog });
    }
    if (url === nuretaTasksUrl && method === "POST") {
      const { model, duration } = z.object({ model: z.string(), duration: z.number() }).parse(body);
      const price = catalog.find(({ id }) => id === model)?.prices[duration];
      if (price === undefined) return new Response(null, { status: 404 });
      if (rejectSubmission) return Response.json({ error: "rejected" }, { status: 422 });
      usage = { price_usd: price };
      return ambiguousSubmission
        ? Response.json({ error: "Provider response lost" }, { status: 500 })
        : Response.json({ id, status: "queued", usage }, { status: 201 });
    }
    if (url === taskUrl && method === "GET") {
      const task = { id, status: result.status, usage };
      if (result.status === "failed") return Response.json({ ...task, usage: { ...usage, refunded: true } });
      if (result.status === "succeeded") return Response.json({ ...task, content: { video_url: result.videoUrl } });
      return Response.json(task);
    }
    if (url === signedClipUrl && method === "GET") {
      return new Response(clip, { headers: { "content-type": "video/mp4", "content-length": String(clip.length) } });
    }
    if (url === taskUrl && method === "DELETE") return Response.json({});
    throw new Error("Unexpected video provider request: " + method + " " + url);
  };
  return { fetch, calls, taskUrl, deliver() { result = { status: "succeeded", videoUrl: signedClipUrl }; } };
}

describe('consumer video (spec/app/gateway/index.md, "Story: Generate a private video with credits")', () => {
  beforeEach(() => {
    vi.stubEnv("SONNELY_NURETA_API_KEY", nuretaKey);
    vi.stubEnv("SONNELY_NURETA_MEDIA_ORIGIN", nuretaMediaOrigin);
  });

  it.each([
    { missing: "SONNELY_NURETA_API_KEY" },
    { missing: "SONNELY_NURETA_MEDIA_ORIGIN" },
  ])("keeps production video and credits untouched without $missing", async ({ missing }) => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv(missing, "");
    const provider = stubVideoProvider();
    const dir = prepareApp(seedPlaygroundCredit);
    const app = openApp(dir, provider.fetch);
    cleanups.push(() => app.dispose());
    await confirmVideoAge(app.handler);
    const availability = await videoRequest(app.handler);
    const quote = await videoRequest(app.handler, "/quote", { body: {} });
    const order = await videoRequest(app.handler, "/jobs", {
      body: { ref: crypto.randomUUID(), wallet, prompt: videoPrompt, maxCharge: acceptedPrice },
    });
    expect({
      availability: [availability.status, videoAvailability.parse(await availability.json())],
      attempts: [quote.status, order.status],
      upstream: provider.calls,
      ledger: readPlaygroundLedger(dir),
    }).toEqual({
      availability: [200, { available: false, models: [], durations: [] }],
      attempts: [503, 503],
      upstream: [],
      ledger: { balance: fundedBalance, entries: [] },
    });
  });

  it('quotes the selected length with markup and reopens the clip and gallery for its wallet (spec/app/gateway/index.md, "A video quote and submission use the selected clip length"; spec/app/nav.md, "Story: Reopen my generated media")', async () => {
    vi.stubEnv("NODE_ENV", "production");
    const provider = stubVideoProvider();
    const dir = prepareApp(seedPlaygroundCredit);
    const ref = crypto.randomUUID();
    const path = "/jobs/" + ref;
    const { id: model } = selectedVideoModel;
    const { charge, price, seconds } = selectedClip;
    const previewPath = galleryPath + "/preview/" + ref;
    const body = { ref, wallet, prompt: videoPrompt, maxCharge: charge, model, seconds };
    const unlisted = directSeedanceModel.id;
    const first = openApp(dir, provider.fetch);
    let firstPending: z.infer<typeof videoState> | undefined;
    try {
      const availability = await videoRequest(first.handler);
      const unsigned = await videoRequest(first.handler, "/quote", { session: "", body: {} });
      const unverifiedQuote = await videoRequest(first.handler, "/quote", { body: {} });
      const unverifiedOrder = await videoRequest(first.handler, "/jobs", { body });
      const unverifiedStatus = await videoRequest(first.handler, path);
      const unverifiedMedia = await videoRequest(first.handler, path + "/media");
      const signedOut = await videoRequest(first.handler, "/age", { session: "", body: { confirmed: true } });
      const unchecked = await videoRequest(first.handler, "/age", { body: { confirmed: false } });
      const pending = await videoRequest(first.handler, "/age");
      await confirmVideoAge(first.handler);
      await confirmVideoAge(first.handler);
      const reusedConfirmation = await videoRequest(first.handler, "/age", { session: renewedToken });
      const otherWallet = await videoRequest(first.handler, "/age", { session: anotherToken });
      expect({
        gated: [unverifiedQuote.status, unverifiedOrder.status, unverifiedStatus.status, unverifiedMedia.status],
        rejected: [signedOut.status, unchecked.status],
        confirmations: await Promise.all([pending, reusedConfirmation, otherWallet].map(async (item) => ageResponse.parse(await item.json()).status)),
        nureta: provider.calls,
        ledger: readPlaygroundLedger(dir),
      }).toEqual({
        gated: [403, 403, 403, 403],
        rejected: [401, 400],
        confirmations: ["required", "confirmed", "required"],
        nureta: [],
        ledger: { balance: fundedBalance, entries: [] },
      });
      await confirmVideoAge(first.handler, anotherToken);
      const legacyQuote = await videoRequest(first.handler, "/quote", { body: {} });
      const quotes = [];
      for (const { id } of offeredVideoModels) {
        const quote = await videoRequest(first.handler, "/quote", { body: { model: id } });
        quotes.push([quote.status, videoQuote.parse(await quote.json())]);
      }
      const longerQuote = await videoRequest(first.handler, "/quote", { body: { model, seconds } });
      quotes.push([longerQuote.status, videoQuote.parse(await longerQuote.json())]);
      const unlistedQuote = await videoRequest(first.handler, "/quote", { body: { model: unlisted } });
      const unsupportedQuote = await videoRequest(first.handler, "/quote", { body: { model, seconds: 6 } });
      const missingPrice = await videoRequest(first.handler, "/quote", { body: { model, seconds: 12 } });
      const unsupportedOrder = await videoRequest(first.handler, "/jobs", { body: { ...body, seconds: 6 } });
      const staleLength = await videoRequest(first.handler, "/jobs", { body: { ...body, maxCharge: selectedVideoModel.charge } });
      const switched = await videoRequest(first.handler, "/jobs", { session: anotherToken, body });
      const insufficient = await videoRequest(first.handler, "/jobs", { session: anotherToken, body: { ...body, wallet: anotherWallet } });
      const stale = await videoRequest(first.handler, "/jobs", { body: { ...body, maxCharge: charge - 1 } });
      const providerPriceOnly = await videoRequest(first.handler, "/jobs", {
        body: { ...body, maxCharge: Math.round(price * 1_000_000) },
      });
      const unlistedOrder = await videoRequest(first.handler, "/jobs", { body: { ...body, model: unlisted } });
      expect({
        availability: [availability.status, videoAvailability.parse(await availability.json())],
        quotes: [[legacyQuote.status, videoQuote.parse(await legacyQuote.json())], ...quotes],
        rejected: [
          unsigned.status, unlistedQuote.status, unsupportedQuote.status, missingPrice.status, unsupportedOrder.status,
          staleLength.status, switched.status, insufficient.status, stale.status, providerPriceOnly.status, unlistedOrder.status,
        ],
        upstream: provider.calls,
        ledger: readPlaygroundLedger(dir),
      }).toEqual({
        availability: [200, { available: true, models: offeredVideoModels.map(({ id, name }) => ({ id, name })), durations: [5, 8, 10, 12, 15] }],
        quotes: [
          [200, { maxCharge: acceptedPrice }],
          ...offeredVideoModels.map(({ id, charge }) => [200, { maxCharge: charge, model: id }]),
          [200, { maxCharge: charge, model, seconds }],
        ],
        rejected: [401, 400, 400, 503, 400, 409, 409, 402, 409, 409, 400],
        upstream: Array.from({ length: 10 }, () => nuretaQuoteCall),
        ledger: { balance: fundedBalance, entries: [] },
      });
      const submitted = await videoRequest(first.handler, "/jobs", { body });
      const status = await videoRequest(first.handler, path);
      const media = await videoRequest(first.handler, path + "/media");
      const started = videoState.parse(await submitted.json());
      const startedAt = started.startedAt ?? 0;
      expect(startedAt).toBeGreaterThan(0);
      firstPending = started;
      expect({
        submission: submitted.status,
        state: started,
        poll: videoState.parse(await status.json()),
        media: media.status,
        preview: (await first.handler(playgroundRequest(previewPath))).status,
        ledger: readPlaygroundLedger(dir),
      }).toEqual({
        submission: 202,
        state: { ref, stage: "pending", startedAt },
        poll: { ref, stage: "pending", startedAt: started.startedAt },
        media: 404,
        preview: 404,
        ledger: { balance: fundedBalance - charge, entries: [{ wallet, kind: "Reserve", amount: charge }] },
      });
    } finally {
      await first.dispose();
    }

    const resumed = openApp(dir, provider.fetch);
    cleanups.push(() => resumed.dispose());
    const repeated = await videoRequest(resumed.handler, "/jobs", { body });
    expect(videoState.parse(await repeated.json())).toEqual(firstPending);
    provider.deliver();

    const ready = { ref, stage: "ready", charge };
    await expect.poll(async () => videoState.parse(await (await videoRequest(resumed.handler, path)).json()), {
      timeout: 7_000, interval: 100,
    }).toEqual(ready);
    const again = await videoRequest(resumed.handler, path);
    const otherState = await videoRequest(resumed.handler, path, { session: anotherToken });
    const otherClip = await videoRequest(resumed.handler, path + "/media", { session: anotherToken });
    const unsignedClip = await videoRequest(resumed.handler, path + "/media", { session: "" });
    const media = await videoRequest(resumed.handler, path + "/media");
    const range = await videoRequest(resumed.handler, path + "/media", { range: "bytes=4-7" });
    const galleryEntries = await gallery(resumed.handler);
    expect(galleryEntries.map(({ kind, ref, startedAt, expiresAt }) => [kind, ref, startedAt, expiresAt > startedAt])).toEqual([
      ["video", ref, firstPending?.startedAt, true],
    ]);
    const preview = await resumed.handler(playgroundRequest(previewPath));
    expect({
      owner: [preview.status, await preview.json()],
      anotherWallet: [await gallery(resumed.handler, anotherToken),
        (await resumed.handler(playgroundRequest(previewPath, { session: anotherToken }))).status],
    }).toEqual({ owner: [200, { details: { prompt: videoPrompt, model, seconds } }], anotherWallet: [[], 404] });
    expect((await clearHistory(resumed.handler)).status).toBe(200);
    expect([
      await gallery(resumed.handler),
      (await resumed.handler(playgroundRequest(previewPath))).status,
      (await videoRequest(resumed.handler, path + "/media")).status,
    ]).toEqual([[], 404, 200]);
    expect({
      state: videoState.parse(await again.json()),
      walletDenials: [otherState.status, otherClip.status, unsignedClip.status],
      media: [
        media.status, media.headers.get("content-type"), media.headers.get("cache-control"),
        new Uint8Array(await media.arrayBuffer()),
      ],
      range: [range.status, range.headers.get("content-range"), await range.text()],
      pollAuthorizations: new Set(provider.calls.filter(({ url, method }) => url === provider.taskUrl && method === "GET")
        .map(({ authorization }) => authorization)),
      providerChanges: provider.calls.filter(({ url, method }) => method !== "GET" || url === signedClipUrl),
      ledger: readPlaygroundLedger(dir),
    }).toEqual({
      state: ready,
      walletDenials: [404, 404, 401],
      media: [200, "video/mp4", "private, no-store", clip],
      range: [206, "bytes 4-7/" + clip.length, "ftyp"],
      pollAuthorizations: new Set([nuretaAuthorization]),
      providerChanges: [
        { ...nuretaCreateCall, body: { ...nuretaCreateCall.body, model, duration: seconds } },
        { url: signedClipUrl, method: "GET", authorization: null },
        { url: provider.taskUrl, method: "DELETE", authorization: nuretaAuthorization },
      ],
      ledger: {
        balance: fundedBalance - charge,
        entries: [
          { wallet, kind: "Reserve", amount: charge },
          { wallet, kind: "Release", amount: charge },
          { wallet, kind: "Charge", amount: charge },
        ],
      },
    });
  }, 10_000);

  it.each([
    {
      scenario: "a confirmed refund",
      result: { status: "failed" } satisfies VideoProviderResult,
      stage: "failed",
      balance: fundedBalance,
      entries: [
        { wallet, kind: "Reserve", amount: acceptedPrice },
        { wallet, kind: "Release", amount: acceptedPrice },
      ],
    },
    {
      scenario: "a signed clip from a different origin",
      result: { status: "succeeded", videoUrl: "https://media.nureta.test.other.test/signed/clip" } satisfies VideoProviderResult,
      stage: "review",
      balance: fundedBalance - acceptedPrice,
      entries: [{ wallet, kind: "Reserve", amount: acceptedPrice }],
    },
  ])("preserves the wallet credit rules for $scenario", async ({ result, stage, balance, entries }) => {
    const provider = stubVideoProvider({ result });
    const dir = prepareApp(seedPlaygroundCreditAndAdmin);
    const app = openApp(dir, provider.fetch);
    cleanups.push(() => app.dispose());
    await confirmVideoAge(app.handler);
    const ref = crypto.randomUUID();
    const path = "/jobs/" + ref;
    const order = await videoRequest(app.handler, "/jobs", {
      body: { ref, wallet, prompt: videoPrompt, maxCharge: acceptedPrice },
    });
    await expect.poll(async () => videoState.parse(await (await videoRequest(app.handler, path)).json())).toEqual({ ref, stage });
    const media = await videoRequest(app.handler, path + "/media");
    const ordered = videoState.parse(await order.json());
    expect(ordered.startedAt ?? 0).toBeGreaterThan(0);
    expect({
      order: [order.status, ordered],
      media: media.status,
      upstream: provider.calls.filter(({ method }) => method !== "DELETE"),
      ledger: readPlaygroundLedger(dir),
    }).toEqual({
      order: [202, { ref, stage: "pending", startedAt: ordered.startedAt }],
      media: 404,
      upstream: [nuretaQuoteCall, nuretaCreateCall, { url: provider.taskUrl, method: "GET", authorization: nuretaAuthorization }],
      ledger: { balance, entries },
    });
    if (stage === "review") {
      expect(await heldRows(app.handler)).toEqual([
        { id: "consumer-video:" + wallet + ":" + ref, wallet, cost: acceptedPrice, providerRequest: "cgt-20261130-video-test", status: "pending", kind: "video", videoRef: ref },
      ]);
    }
  });

  it('removes artifact bytes whose owning job does not retain them (spec/app/gateway/index.md, "Artifact bytes have one owning job and a bounded lifetime")', async () => {
    const dir = prepareApp(seedPlaygroundCredit);
    const prefix = "consumer-video/job/" + wallet + "/";
    const unreadableOwner = prefix + "first-unreadable-video";
    const unreadableArtifact = join(dir, encodeURIComponent(unreadableOwner + "/mp4"));
    const orphanedArtifact = join(dir, encodeURIComponent(prefix + "orphaned-video-ref-123456/mp4"));
    writeFileSync(join(dir, encodeURIComponent(unreadableOwner)), "{");
    writeFileSync(unreadableArtifact, clip);
    writeFileSync(orphanedArtifact, clip);
    const app = openApp(dir, stubVideoProvider().fetch);
    cleanups.push(() => app.dispose());
    await expect.poll(() => [unreadableArtifact, orphanedArtifact].map(existsSync), { timeout: 12_000, interval: 250 })
      .toEqual([true, false]);
  }, 15_000);

  // spec/app/billing/index.md, "Story: Record a held-credit decision"
  it("holds an uncertain submission and releases it once after an authorized review", async () => {
    const provider = stubVideoProvider({ ambiguousSubmission: true });
    const dir = prepareApp(seedPlaygroundCreditAndAdmin);
    const app = openApp(dir, provider.fetch);
    cleanups.push(() => app.dispose());
    await confirmVideoAge(app.handler);
    const ref = crypto.randomUUID();
    const body = { ref, wallet, prompt: videoPrompt, maxCharge: acceptedPrice };
    const first = await videoRequest(app.handler, "/jobs", { body });
    const review = { ref, stage: "review" };
    await expect.poll(async () => videoState.parse(await (await videoRequest(app.handler, "/jobs/" + ref)).json())).toEqual(review);
    const repeated = await videoRequest(app.handler, "/jobs", { body });
    const media = await videoRequest(app.handler, "/jobs/" + ref + "/media");
    expect({
      accepted: first.status,
      repeated: videoState.parse(await repeated.json()),
      media: media.status,
      upstream: provider.calls.filter(({ method }) => method === "POST"),
      ledger: readPlaygroundLedger(dir),
    }).toEqual({
      accepted: 202,
      repeated: review,
      media: 404,
      upstream: [nuretaCreateCall],
      ledger: { balance: fundedBalance - acceptedPrice, entries: [{ wallet, kind: "Reserve", amount: acceptedPrice }] },
    });

    expect(await heldRows(app.handler)).toEqual([
      { id: "consumer-video:" + wallet + ":" + ref, wallet, cost: acceptedPrice, status: "pending", kind: "video", videoRef: ref },
    ]);

    const providerEvidence = "The provider billing report contains no charge for this clip.";
    const release = (session: string, evidence = providerEvidence) => app.handler(playgroundRequest(
      "/api/admin/consumer-video/review",
      { session, body: { wallet, ref, evidence } },
    ));
    const denied = await release(token);
    const released = await release(anotherToken);
    const duplicate = await release(anotherToken);
    const conflict = await release(anotherToken, "This is a different decision.");
    const ended = await videoRequest(app.handler, "/jobs/" + ref);
    const releasedHeld = await heldRows(app.handler);
    const audit = Reconciliation.parseState(JSON.parse(readFileSync(join(dir, "billing-provider-reconciliation"), "utf8")));
    expect({
      resolutions: [denied.status, released.status, duplicate.status, conflict.status],
      ended: videoState.parse(await ended.json()),
      ledger: readPlaygroundLedger(dir),
      audit: audit?.reviews.map(({ operator, evidence, held, charged }) => ({ operator, evidence, held, charged })),
      applied: audit?.appliedReviews,
      releasedHeld,
    }).toEqual({
      resolutions: [403, 200, 200, 409],
      ended: { ref, stage: "failed" },
      ledger: {
        balance: fundedBalance,
        entries: [
          { wallet, kind: "Reserve", amount: acceptedPrice },
          { wallet, kind: "Release", amount: acceptedPrice },
        ],
      },
      audit: [{ operator: anotherWallet, evidence: providerEvidence, held: acceptedPrice, charged: 0 }],
      applied: [audit?.reviews[0]?.reference],
      releasedHeld: [],
    });
  });

  // spec/app/billing/index.md, "Story: Record a held-credit decision"
  it("keeps the provider request visible after releasing a reviewed video", async () => {
    const provider = stubVideoProvider({
      result: { status: "succeeded", videoUrl: "https://media.nureta.test.other.test/signed/clip" },
    });
    const dir = prepareApp((dir) => {
      seedPlaygroundCredit(dir);
      writeFileSync(join(dir, "playground-admin"), JSON.stringify({
        ...Admin.initial,
        ops: { roster: [{ wallet: anotherWallet, role: "Admin" }] },
      }));
    });
    const app = openApp(dir, provider.fetch);
    cleanups.push(() => app.dispose());
    await confirmVideoAge(app.handler);
    const ref = crypto.randomUUID();
    await videoRequest(app.handler, "/jobs", {
      body: { ref, wallet, prompt: videoPrompt, maxCharge: acceptedPrice },
    });
    await expect.poll(async () => videoState.parse(await (await videoRequest(app.handler, "/jobs/" + ref)).json())).toEqual({ ref, stage: "review" });
    const evidence = "The provider billing report contains no charge for this clip.";
    const release = await app.handler(playgroundRequest(
      "/api/admin/consumer-video/review",
      { session: anotherToken, body: { wallet, ref, evidence } },
    ));
    const reviewsPath = "/api/admin/consumer-video/reviews";
    const restrictedRequest = playgroundRequest(reviewsPath);
    restrictedRequest.headers.set("accept", apiErrorMediaType);
    const restricted = await app.handler(restrictedRequest);
    const response = await app.handler(playgroundRequest(reviewsPath, { session: anotherToken }));
    const rows = z.object({
      rows: z.array(z.object({
        ref: z.string(),
        upstream: z.string(),
        stage: z.string(),
        evidence: z.string().nullable(),
        applied: z.boolean(),
      })),
    }).parse(await response.json()).rows;
    expect({
      release: release.status,
      restricted: [restricted.status, restricted.headers.get("content-type"), await restricted.json() as unknown],
      response: response.status,
      row: rows.find((row) => row.ref === ref),
    }).toEqual({
      release: 200,
      restricted: [403, apiErrorMediaType, { error: { message: "Administrator access required.", type: "invalid_request_error", param: null, code: null } }],
      response: 200,
      row: { ref, upstream: "cgt-20261130-video-test", stage: "failed", evidence, applied: true },
    });
  });
});


const publicVideoPath = "/api/sonnely/v1/videos/generations";
const publicVideoToken = "playground-public-video-key";
const secondVideoToken = "playground-second-video-key";

function seedPublicVideoKey(dir: string, balance = fundedBalance) {
  seedPlaygroundCredit(dir);
  if (balance !== fundedBalance) {
    writeFileSync(join(dir, "playground-ledger"), JSON.stringify({
      balance,
      entries: [{ wallet, kind: "Credit", detail: "seed", amount: balance }],
    }));
  }
  writeFileSync(join(dir, "playground-keys"), JSON.stringify({
    keys: [publicVideoToken, secondVideoToken].map((secret, index) => ({
      id: "public-video-key-" + index,
      label: "Public video key " + index,
      prefix: "sonnely_live_video_" + index,
      hash: createHash("sha256").update(secret).digest("hex"),
      wallet,
      project: "",
      scopes: ["inference"],
      cap: 0,
      dailyCap: 0,
      expiresAt: 0,
      status: "Active",
      createdAt: 1,
      lastUsedAt: 0,
      spent: 0,
      dayKey: "",
      daySpent: 0,
    })),
    refundRefs: [],
  }));
}

function publicVideoRequest(handler: (request: Request) => Promise<Response>, path = "", options: RequestOptions = {}) {
  return handler(playgroundRequest(publicVideoPath + path, { session: "", bearer: publicVideoToken, ...options }));
}

describe('bearer video generation (spec/app/gateway/index.md, "Story: Generate a private video with credits")', () => {
  beforeEach(() => {
    vi.stubEnv("SONNELY_NURETA_API_KEY", nuretaKey);
    vi.stubEnv("SONNELY_NURETA_MEDIA_ORIGIN", nuretaMediaOrigin);
  });

  it("uses the inference key scope, price ceiling, credit hold, and public error envelope", async () => {
    const provider = stubVideoProvider();
    const dir = prepareApp((dir) => seedPublicVideoKey(dir, acceptedPrice - 1));
    const app = openApp(dir, provider.fetch);
    cleanups.push(() => app.dispose());
    await confirmVideoAge(app.handler);
    const quote = await publicVideoRequest(app.handler, "/quote", { body: {} });
    const anonymous = await publicVideoRequest(app.handler, "", { bearer: undefined, body: { prompt: videoPrompt, max_cost_microusd: acceptedPrice }, idempotencyKey: "public-video-auth" });
    const missingIdempotency = await publicVideoRequest(app.handler, "", { body: { prompt: videoPrompt, max_cost_microusd: acceptedPrice } });
    const invalidModel = await publicVideoRequest(app.handler, "", { body: { model: directSeedanceModel.id, prompt: videoPrompt, max_cost_microusd: acceptedPrice }, idempotencyKey: "public-video-model" });
    const invalidSeconds = await publicVideoRequest(app.handler, "", { body: { seconds: 6, prompt: videoPrompt, max_cost_microusd: acceptedPrice }, idempotencyKey: "public-video-seconds" });
    const insufficient = await publicVideoRequest(app.handler, "", { body: { prompt: videoPrompt, max_cost_microusd: acceptedPrice }, idempotencyKey: "public-video-credit" });
    const insufficientRetry = await publicVideoRequest(app.handler, "", { body: { prompt: videoPrompt, max_cost_microusd: acceptedPrice }, idempotencyKey: "public-video-credit" });
    const staleCeiling = await publicVideoRequest(app.handler, "", { body: { prompt: videoPrompt, max_cost_microusd: acceptedPrice - 1 }, idempotencyKey: "public-video-ceiling" });
    expect({
      quote: [quote.status, await quote.json()],
      failures: await Promise.all([anonymous, missingIdempotency, invalidModel, invalidSeconds, insufficient, insufficientRetry, staleCeiling].map(async (response): Promise<[number, unknown]> => [response.status, await response.json() as unknown])),
      upstreamCreates: provider.calls.filter(({ method }) => method === "POST"),
      ledger: readPlaygroundLedger(dir),
    }).toEqual({
      quote: [200, { object: "video.generation.quote", model: defaultVideoModel.id, seconds: 5, max_cost_microusd: acceptedPrice }],
      failures: [
        [401, { error: { message: "A valid bearer key is required.", type: "invalid_request_error", param: null, code: null } }],
        [400, { error: { message: "Provide a valid Idempotency-Key header.", type: "invalid_request_error", param: "Idempotency-Key", code: "idempotency_key_required" } }],
        [400, { error: { message: "Choose an available video model.", type: "invalid_request_error", param: "model", code: "invalid_model" } }],
        [400, { error: { message: "Choose a supported clip length.", type: "invalid_request_error", param: "seconds", code: "invalid_seconds" } }],
        [402, { error: { message: "Insufficient compute credits.", type: "insufficient_quota", param: null, code: null } }],
        [402, { error: { message: "Insufficient compute credits.", type: "insufficient_quota", param: null, code: null } }],
        [409, { error: { message: "The current price exceeds max_cost_microusd.", type: "invalid_request_error", param: "max_cost_microusd", code: "max_cost_exceeded" } }],
      ],
      upstreamCreates: [],
      ledger: { balance: acceptedPrice - 1, entries: [] },
    });
  });


  it("returns the documented accepted failure projection when the provider rejects submission", async () => {
    const provider = stubVideoProvider({ rejectSubmission: true });
    const dir = prepareApp(seedPublicVideoKey);
    const app = openApp(dir, provider.fetch);
    cleanups.push(() => app.dispose());
    await confirmVideoAge(app.handler);
    const body = { prompt: videoPrompt, max_cost_microusd: acceptedPrice };
    const submitted = await publicVideoRequest(app.handler, "", { body, idempotencyKey: "public-video-rejected" });
    const projection = await submitted.json() as { id: string; status: string; charge_microusd?: number };
    const replay = await publicVideoRequest(app.handler, "", { body, idempotencyKey: "public-video-rejected" });
    const replayed = await replay.json() as { id: string; status: string };
    const usage = Usage.parseState(JSON.parse(readFileSync(join(dir, "playground-usage"), "utf8")));
    expect({
      submission: [submitted.status, projection.status, projection.charge_microusd],
      replay: [replay.status, replayed.id, replayed.status],
      usage: usage?.rows.find(({ id }) => id === projection.id)?.status,
      ledger: readPlaygroundLedger(dir),
    }).toEqual({
      submission: [202, "failed", 0],
      replay: [202, projection.id, "failed"],
      usage: "Failed",
      ledger: {
        balance: fundedBalance,
        entries: [
          { wallet, kind: "Reserve", amount: acceptedPrice },
          { wallet, kind: "Release", amount: acceptedPrice },
        ],
      },
    });
  });

  it('routes a public video hold to usage review without creating a browser video review row (spec/app/billing/index.md, "Story: Record a held-credit decision")', async () => {
    const provider = stubVideoProvider({ ambiguousSubmission: true });
    const dir = prepareApp((dir) => {
      seedPublicVideoKey(dir);
      seedPlaygroundCreditAndAdmin(dir);
    });
    const first = openApp(dir, provider.fetch);
    cleanups.push(() => first.dispose());
    await confirmVideoAge(first.handler);
    const response = await publicVideoRequest(first.handler, "", {
      body: { prompt: videoPrompt, max_cost_microusd: acceptedPrice },
      idempotencyKey: "public-video-review-queue",
    });
    const job = z.object({ id: z.string(), status: z.string() }).parse(await response.json());
    expect([response.status, job.status]).toEqual([202, "review"]);
    await first.dispose();

    const usageFile = join(dir, "playground-usage");
    const usage = Usage.parseState(JSON.parse(readFileSync(usageFile, "utf8")));
    if (usage === undefined) throw new Error("Missing public video usage state");
    writeFileSync(usageFile, JSON.stringify({
      rows: usage.rows.map((row) => row.id === job.id ? { ...row, time: row.time - Usage.pendingReviewMs } : row),
    }));
    const app = openApp(dir, provider.fetch);
    cleanups.push(() => app.dispose());
    const reviews = await app.handler(playgroundRequest("/api/admin/consumer-video/reviews", { session: anotherToken }));
    const browserRows = z.object({ rows: z.array(z.object({ ref: z.string() })) }).parse(await reviews.json()).rows;
    const publicHold = (await heldRows(app.handler)).find(({ id }) => id === job.id);
    expect({
      browserQueueStatus: reviews.status,
      appearsInBrowserQueue: browserRows.some(({ ref }) => ref === job.id),
      hold: publicHold,
    }).toEqual({
      browserQueueStatus: 200,
      appearsInBrowserQueue: false,
      hold: { id: job.id, wallet, model: defaultVideoModel.id, cost: acceptedPrice, status: "pending", kind: "usage" },
    });
  });

  it("creates an idempotent asynchronous job, settles verified delivery, and serves ranged media", async () => {
    const provider = stubVideoProvider();
    const dir = prepareApp(seedPublicVideoKey);
    let app = openApp(dir, provider.fetch);
    cleanups.push(() => app.dispose());
    await confirmVideoAge(app.handler);
    const body = { model: selectedVideoModel.id, seconds: selectedClip.seconds, prompt: videoPrompt, max_cost_microusd: selectedClip.charge };
    const submitted = await publicVideoRequest(app.handler, "", { body, idempotencyKey: "public-video-journey" });
    const created = await submitted.json() as { id: string; status: string; poll_url: string };
    const replay = await publicVideoRequest(app.handler, "", { body, idempotencyKey: "public-video-journey" });
    const replayed = await replay.json() as { id: string; status: string };
    expect([submitted.status, created.status, replay.status, replayed.id, replayed.status]).toEqual([202, "pending", 202, created.id, "pending"]);
    const journal = Reconciliation.parseState(JSON.parse(readFileSync(join(dir, "billing-provider-reconciliation"), "utf8")));
    expect(journal?.metering.find(({ reference }) => reference === created.id)).toMatchObject({
      keyId: "public-video-key-0", endpoint: "VideoGenerations", provider: "Nureta", reserve: selectedClip.charge, providerSubmitted: true, closed: false,
    });
    const conflict = await publicVideoRequest(app.handler, "", {
      body: { ...body, max_cost_microusd: body.max_cost_microusd + 1 },
      idempotencyKey: "public-video-journey",
    });
    expect(conflict.status).toBe(409);
    expect(provider.calls.filter(({ method }) => method === "POST")).toHaveLength(1);
    const foreign = await publicVideoRequest(app.handler, "/" + created.id, { bearer: secondVideoToken });
    expect(foreign.status).toBe(404);
    const pending = await publicVideoRequest(app.handler, "/" + created.id);
    expect([pending.status, (await pending.json() as { status: string }).status]).toEqual([200, "pending"]);
    await app.dispose();
    app = openApp(dir, provider.fetch);
    provider.deliver();
    let readyBody: { status: string; media_url?: string; charge_microusd?: number } | undefined;
    await expect.poll(async () => {
      const response = await publicVideoRequest(app.handler, "/" + created.id);
      readyBody = await response.json() as typeof readyBody;
      return readyBody?.status;
    }, { timeout: 7_000, interval: 100 }).toBe("ready");
    expect(readyBody?.charge_microusd).toBe(selectedClip.charge);
    const media = await publicVideoRequest(app.handler, "/" + created.id + "/media");
    const range = await publicVideoRequest(app.handler, "/" + created.id + "/media", { range: "bytes=4-7" });
    const unauthorizedMedia = await publicVideoRequest(app.handler, "/" + created.id + "/media", { bearer: secondVideoToken });
    expect(unauthorizedMedia.status).toBe(404);
    const usage = Usage.parseState(JSON.parse(readFileSync(join(dir, "playground-usage"), "utf8")));
    const keys = WorkspaceKeys.parseState(JSON.parse(readFileSync(join(dir, "playground-keys"), "utf8")));
    const row = usage?.rows.find(({ id }) => id === created.id);
    expect({
      media: [media.status, media.headers.get("content-type"), new Uint8Array(await media.arrayBuffer())],
      range: [range.status, range.headers.get("content-range"), await range.text()],
      usage: row && { provider: row.provider, status: row.status, cost: row.cost, model: row.model },
      keySpent: keys?.keys[0]?.spent,
      ledger: readPlaygroundLedger(dir),
      create: provider.calls.find(({ method }) => method === "POST")?.body,
    }).toEqual({
      media: [200, "video/mp4", clip],
      range: [206, "bytes 4-7/" + clip.length, "ftyp"],
      usage: { provider: "Nureta", status: "Complete", cost: selectedClip.charge, model: selectedVideoModel.id },
      keySpent: selectedClip.charge,
      ledger: {
        balance: fundedBalance - selectedClip.charge,
        entries: [
          { wallet, kind: "Reserve", amount: selectedClip.charge },
          { wallet, kind: "Release", amount: selectedClip.charge },
          { wallet, kind: "Charge", amount: selectedClip.charge },
        ],
      },
      create: { ...nuretaCreateCall.body, model: selectedVideoModel.id, duration: selectedClip.seconds },
    });
  }, 10_000);
});
