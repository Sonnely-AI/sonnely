import { createHash } from "node:crypto";
import { createServer, request as httpRequest, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { ConfigProvider, Effect, Exit, Layer, Schema, Scope } from "effect";
import { HttpRouter } from "effect/http";
import { generateKeyPairSigner } from "@solana/kit";
import * as KeyValueStore from "effect/persistence/KeyValueStore";
import { NodeHttpServer } from "@effect/platform-node";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WebSocket, WebSocketServer } from "ws";
import * as Admin from "../gen/app__admin.effect.vibe";
import * as Crm from "../gen/app__admin__crm.effect.vibe";
import * as Ledger from "../gen/app__billing__ledger.effect.vibe";
import * as Requests from "../gen/app__gateway__requests.effect.vibe";
import * as Referrals from "../gen/app__admin__referrals.effect.vibe";
import * as WorkspaceKeys from "../gen/app__keys.effect.vibe";
import * as Session from "../gen/app__session.effect.vibe";
import * as Teams from "../gen/app__teams.effect.vibe";
import * as Usage from "../gen/app__usage.effect.vibe";
import { realtimeApi } from "../src/api/realtime.vibe";
import { sessionApi } from "../src/api/session.vibe";

const realtimeUpstream = vi.hoisted(() => ({ open: vi.fn() }));

vi.mock("tinfoil", () => ({
  SecureClient: class {
    ready() { return Promise.resolve(); }
    getVerificationDocument() {
      return { securityVerified: true, configRepo: "test/router", releaseDigest: "test-digest" };
    }
    createWebSocket = realtimeUpstream.open;
  },
}));

const wallet = "realtime-test-wallet";
const bearer = "realtime-test-secret";
const bearerHash = createHash("sha256").update(bearer).digest("hex");

let stateInstance = 0;

const stateLayer = () => {
  const instance = ++stateInstance;
  return Layer.provideMerge(
    Layer.mergeAll(
      WorkspaceKeys.stored(`realtime-test-keys-${instance}`),
      Admin.stored(`realtime-test-admin-${instance}`),
      Crm.stored(`realtime-test-crm-${instance}`),
      Referrals.stored(`realtime-test-referrals-${instance}`),
      Teams.stored(`realtime-test-teams-${instance}`),
      Ledger.stored(`realtime-test-ledger-${instance}`),
      Usage.stored(`realtime-test-usage-${instance}`),
      Requests.stored(`realtime-test-requests-${instance}`),
      Session.stored(`realtime-test-session-${instance}`),
    ),
    KeyValueStore.layerMemory,
  );
}

type GatewayRuntime = {
  server: Server;
  scope: Scope.Closeable;
  wss: WebSocketServer;
  port: number;
  keys: WorkspaceKeys.Machine.Shape;
  ledger: Ledger.Machine.Shape;
  usage: Usage.Machine.Shape;
  requests: Requests.Machine.Shape;
  referrals: Referrals.Machine.Shape;
  crm: Crm.Machine.Shape;
};

const listen = (server: Server) =>
  new Promise<number>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve((server.address() as AddressInfo).port));
  });

async function startGateway() {
  const program = Effect.gen(function* () {
    const keys = yield* WorkspaceKeys.Machine;
    const ledger = yield* Ledger.Machine;
    const usage = yield* Usage.Machine;
    const requests = yield* Requests.Machine;
    const referrals = yield* Referrals.Machine;
    const crm = yield* Crm.Machine;
    yield* crm.send({
      type: "saveProfile", wallet, name: "", username: "", joined: 1, onboarding: "later",
      termsVersion: Crm.termsVersion, termsAcceptedAt: 1, inviter: "", now: 1,
    });
    const scope = yield* Scope.make();
    const app = yield* HttpRouter.toHttpEffect(Layer.mergeAll(realtimeApi, sessionApi)).pipe(
      Effect.provideService(Scope.Scope, scope),
    );
    const handler = yield* NodeHttpServer.makeHandler(app, { scope });
    const wss = new WebSocketServer({ noServer: true });
    const upgradeHandler = yield* NodeHttpServer.makeUpgradeHandler(Effect.succeed(wss), app, { scope });
    const server = createServer();
    server.on("request", (request, response) => handler(request, response));
    server.on("upgrade", (request, socket, head) => upgradeHandler(request, socket, head));
    const port = yield* Effect.promise(() => listen(server));
    return { server, scope, wss, port, keys, ledger, usage, requests, referrals, crm } satisfies GatewayRuntime;
  });
  return Effect.runPromise(program.pipe(Effect.provide(stateLayer()), Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromEnv())));
}

async function stopGateway(runtime: GatewayRuntime) {
  await Effect.runPromise(Scope.close(runtime.scope, Exit.void));
  runtime.server.closeAllConnections();
  await new Promise<void>((resolve, reject) => runtime.server.close((error) => error ? reject(error) : resolve()));
  runtime.wss.close();
}

async function createInferenceKey(keys: WorkspaceKeys.Machine.Shape) {
  await Effect.runPromise(keys.send(
    {
      type: "create",
      id: "realtime-key",
      label: "Realtime",
      prefix: "sonnely_live_realtime",
      hash: bearerHash,
      project: "",
      scopes: ["inference"],
      cap: 0,
      dailyCap: 0,
      expiresAt: 0,
      now: 1,
    },
    wallet,
  ));
}

const decodeChallenge = Schema.decodeUnknownSync(Schema.Struct({ message: Schema.String }));

function responseCookie(response: Response, name: string) {
  const cookie = response.headers.getSetCookie().find((row) => row.startsWith(`${name}=`))?.split(";")[0];
  if (!cookie) throw new Error(`Expected ${name} cookie`);
  return cookie;
}

async function signIn(origin: string) {
  const signer = await generateKeyPairSigner();
  const challenge = await fetch(`${origin}/api/session/challenge`, {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ wallet: signer.address }),
  });
  expect(challenge.status).toBe(200);
  const { message } = decodeChallenge(await challenge.json());
  const [signed] = await signer.signMessages([{ content: new TextEncoder().encode(message), signatures: {} }]);
  const signature = signed?.[signer.address];
  if (!signature) throw new Error("Expected a signed challenge");
  const verified = await fetch(`${origin}/api/session/verify`, {
    method: "POST",
    headers: { origin, "content-type": "application/json", cookie: responseCookie(challenge, "sonnely_challenge") },
    body: JSON.stringify({ wallet: signer.address, signature: [...signature] }),
  });
  expect(verified.status).toBe(200);
  return { wallet: signer.address, cookie: responseCookie(verified, "sonnely_session") };
}

function upgradeRequest(port: number, authorization?: string) {
  return new Promise<{ status: number; body: string }>((resolve, reject) => {
    const key = Buffer.alloc(16, 1).toString("base64");
    const outgoing = httpRequest({
      host: "127.0.0.1",
      port,
      path: "/api/sonnely/v1/realtime?model=voxtral-mini-4b-realtime",
      headers: {
        connection: "Upgrade",
        upgrade: "websocket",
        "sec-websocket-key": key,
        "sec-websocket-version": "13",
        ...(authorization ? { authorization } : {}),
      },
    }, (response) => {
      let body = "";
      response.setEncoding("utf8");
      response.on("data", (chunk) => body += chunk);
      response.on("end", () => resolve({ status: response.statusCode ?? 0, body }));
    });
    outgoing.on("error", reject);
    outgoing.end();
  });
}

afterEach(() => {
  vi.clearAllMocks();
  delete process.env.TINFOIL_API_KEY;
});

describe("gateway realtime", () => {
  // spec/app/gateway/realtime.md, "Story: Run a metered realtime transcription"
  it("refuses an unauthenticated upgrade before opening a meter", async () => {
    const gateway = await startGateway();
    try {
      const response = await upgradeRequest(gateway.port);
      expect(response.status).toBe(401);
      expect(response.body).toContain("bearer key or signed-in console session");
      expect((await Effect.runPromise(gateway.usage.get())).rows).toHaveLength(0);
      expect((await Effect.runPromise(gateway.requests.get())).requests).toHaveLength(0);
    } finally {
      await stopGateway(gateway);
    }
  });

  // spec/app/gateway/realtime.md, "Story: Run a metered realtime transcription"
  it("refuses the upgrade honestly when no realtime provider is configured", async () => {
    const gateway = await startGateway();
    try {
      await createInferenceKey(gateway.keys);
      const response = await upgradeRequest(gateway.port, "Bearer " + bearer);
      expect(response.status).toBe(503);
      expect(response.body).toContain("awaiting provider activation");
      expect((await Effect.runPromise(gateway.usage.get())).rows).toHaveLength(0);
      expect((await Effect.runPromise(gateway.requests.get())).requests).toHaveLength(0);
    } finally {
      await stopGateway(gateway);
    }
  });

  // spec/app/gateway/realtime.md, "Story: Run a metered realtime transcription"
  it("bridges committed audio upstream and settles 15 micro-USD for 6400 PCM bytes", async () => {
    process.env.TINFOIL_API_KEY = "provider-secret";
    const upstreamEvents: Record<string, unknown>[] = [];
    const upstream = new WebSocketServer({ port: 0, host: "127.0.0.1" });
    await new Promise<void>((resolve) => upstream.on("listening", resolve));
    const upstreamPort = (upstream.address() as AddressInfo).port;
    upstream.on("connection", (socket) => {
      socket.send(JSON.stringify({ type: "session.created" }));
      socket.on("message", (data) => {
        const event = JSON.parse((data as Buffer).toString("utf8")) as Record<string, unknown>;
        upstreamEvents.push(event);
        if (event.type === "input_audio_buffer.commit" && event.final === true) {
          socket.send(JSON.stringify({ type: "transcription.delta", delta: "transcribed " }));
          socket.send(JSON.stringify({ type: "transcription.done", text: "transcribed hello" }));
        }
      });
    });
    realtimeUpstream.open.mockImplementation(() => Promise.resolve(new WebSocket("ws://127.0.0.1:" + upstreamPort)));

    const gateway = await startGateway();
    try {
      await createInferenceKey(gateway.keys);
      await Effect.runPromise(gateway.ledger.send({ type: "credit", wallet, detail: "deposit", amount: 100_000 }));
      await Effect.runPromise(gateway.referrals.send({ type: "issueCode", wallet: "referrer", code: "referral-code" }));
      await Effect.runPromise(gateway.referrals.send({ type: "signup", code: "referral-code", wallet, joined: 1 }));
      await Effect.runPromise(gateway.referrals.send({ type: "markFunded", wallet }));
      const messages: Record<string, unknown>[] = [];
      const closed = new Promise<number>((resolve, reject) => {
        const client = new WebSocket(`ws://127.0.0.1:${gateway.port}/api/sonnely/v1/realtime?model=voxtral-mini-4b-realtime`, {
          headers: { authorization: "Bearer " + bearer },
        });
        client.on("message", (data) => {
          const event = JSON.parse((data as Buffer).toString("utf8")) as Record<string, unknown>;
          messages.push(event);
          if (event.type === "session.created") {
            client.send(JSON.stringify({ type: "session.update", model: "voxtral-mini-4b-realtime" }));
            client.send(JSON.stringify({ type: "input_audio_buffer.append", audio: Buffer.alloc(6_400).toString("base64") }));
            client.send(JSON.stringify({ type: "input_audio_buffer.commit" }));
          }
        });
        client.on("close", resolve);
        client.on("error", reject);
      });
      const closeCode = await closed;
      expect(closeCode).toBe(1_000);
      expect(messages.some((event) => event.type === "session.created")).toBe(true);
      expect(messages.some((event) => event.type === "transcription.delta" && event.delta === "transcribed ")).toBe(true);
      const done = messages.find((event) => event.type === "transcription.done");
      expect(done).toMatchObject({ text: "transcribed hello" });
      expect(typeof done?.sonnely_request_id).toBe("string");
      expect(upstreamEvents).toContainEqual({ type: "session.update", model: "voxtral-mini-4b-realtime" });
      expect(upstreamEvents).toContainEqual({ type: "input_audio_buffer.commit" });
      expect(upstreamEvents.some((event) => event.type === "input_audio_buffer.append")).toBe(true);
      expect(upstreamEvents).toContainEqual({ type: "input_audio_buffer.commit", final: true });

      const rows = (await Effect.runPromise(gateway.usage.get())).rows;
      const requests = (await Effect.runPromise(gateway.requests.get())).requests;
      const ledgerRows = (await Effect.runPromise(gateway.ledger.get())).entries;
      const key = (await Effect.runPromise(gateway.keys.get())).keys[0];
      expect(rows[0]).toMatchObject({ model: "voxtral-mini-4b-realtime", provider: "Tinfoil", cost: 15, status: "Complete" });
      expect(requests[0]).toMatchObject({ endpoint: "Realtime", model: "voxtral-mini-4b-realtime", status: "Complete", charged: 15 });
      expect(key?.spent).toBe(15);
      expect(ledgerRows.some((entry) => entry.kind === "Charge" && entry.amount === 15)).toBe(true);
      expect(ledgerRows.some((entry) => entry.kind === "Release" && entry.amount === 2_200)).toBe(true);
      expect((await Effect.runPromise(gateway.referrals.get())).signups[0]?.stage).toBe("Active");
    } finally {
      await stopGateway(gateway);
      await new Promise<void>((resolve) => upstream.close(() => resolve()));
    }
  }, 10_000);

  // spec/app/session.md, "Only an active session can sign out"; spec/app/gateway/realtime.md, "A committed session closes through exactly one proportional settlement"
  it.each([false, true])("closes a signed console socket on sign-out with committed audio %s", async (committed) => {
    process.env.TINFOIL_API_KEY = "provider-secret";
    const upstream = new WebSocketServer({ port: 0, host: "127.0.0.1" });
    await new Promise<void>((resolve) => upstream.on("listening", resolve));
    const upstreamPort = (upstream.address() as AddressInfo).port;
    const commit = Promise.withResolvers<void>();
    const providerClosed = Promise.withResolvers<void>();
    upstream.on("connection", (socket) => {
      socket.send(JSON.stringify({ type: "session.created" }));
      socket.on("message", (data) => {
        const event = JSON.parse((data as Buffer).toString("utf8")) as Record<string, unknown>;
        if (event.type === "input_audio_buffer.commit" && event.final === true) commit.resolve();
      });
      socket.once("close", () => providerClosed.resolve());
    });
    realtimeUpstream.open.mockImplementation(() => Promise.resolve(new WebSocket(`ws://127.0.0.1:${upstreamPort}`)));
    const gateway = await startGateway();
    const origin = `http://127.0.0.1:${gateway.port}`;
    let client: WebSocket | undefined;
    try {
      const { wallet: signedWallet, cookie } = await signIn(origin);
      await Effect.runPromise(gateway.crm.send({
        type: "saveProfile", wallet: signedWallet, name: "", username: "", joined: 1, onboarding: "later",
        termsVersion: Crm.termsVersion, termsAcceptedAt: 1, inviter: "", now: 1,
      }));
      await Effect.runPromise(gateway.ledger.send({ type: "credit", wallet: signedWallet, detail: "deposit", amount: 100_000 }));
      client = new WebSocket(`ws://127.0.0.1:${gateway.port}/api/sonnely/v1/realtime?model=voxtral-mini-4b-realtime`, {
        headers: { origin, cookie },
      });
      const opened = Promise.withResolvers<string>();
      const closed = Promise.withResolvers<number>();
      client.once("message", (data) => opened.resolve((data as Buffer).toString("utf8")));
      client.once("error", opened.reject);
      client.once("close", closed.resolve);
      expect(await opened.promise).toContain('"type":"session.created"');
      if (committed) {
        client.send(JSON.stringify({ type: "input_audio_buffer.append", audio: Buffer.alloc(6_400).toString("base64") }));
        client.send(JSON.stringify({ type: "input_audio_buffer.commit" }));
        await Effect.runPromise(Effect.timeout(Effect.promise(() => commit.promise), "3 seconds"));
      }
      const signedOut = await fetch(`${origin}/api/session/signout`, { method: "POST", headers: { origin, cookie } });
      expect(signedOut.status).toBe(200);
      expect(await Effect.runPromise(Effect.timeout(Effect.promise(() => closed.promise), "2 seconds"))).toBe(1_008);
      await Effect.runPromise(Effect.timeout(Effect.promise(() => providerClosed.promise), "2 seconds"));
      await vi.waitFor(async () => {
        const [row] = (await Effect.runPromise(gateway.usage.get())).rows;
        const { entries } = await Effect.runPromise(gateway.ledger.get());
        const charges = entries.filter((entry) => entry.kind === "Charge").map((entry) => entry.amount);
        const releases = entries.filter((entry) => entry.kind === "Release").map((entry) => entry.amount);
        expect({ status: row?.status, charges, releases }).toEqual(
          committed ? { status: "Complete", charges: [15], releases: [2_200] }
            : { status: "Failed", charges: [], releases: [2_200] },
        );
      }, { timeout: 2_000 });
    } finally {
      client?.terminate();
      await stopGateway(gateway);
      await new Promise<void>((resolve) => upstream.close(() => resolve()));
    }
  }, 10_000);

  type RealtimeRun = {
    closeCode: number;
    messages: Record<string, unknown>[];
    rows: { status?: string; cost?: number }[];
    ledgerRows: { kind?: string }[];
  };

  async function runCommittedSession(behaviour: (socket: WebSocket) => void): Promise<RealtimeRun> {
    process.env.TINFOIL_API_KEY = "provider-secret";
    const upstream = new WebSocketServer({ port: 0, host: "127.0.0.1" });
    await new Promise<void>((resolve) => upstream.on("listening", resolve));
    const upstreamPort = (upstream.address() as AddressInfo).port;
    upstream.on("connection", (socket) => {
      socket.send(JSON.stringify({ type: "session.created" }));
      socket.on("message", (data) => {
        const event = JSON.parse((data as Buffer).toString("utf8")) as Record<string, unknown>;
        if (event.type === "input_audio_buffer.commit" && event.final === true) behaviour(socket);
      });
    });
    realtimeUpstream.open.mockImplementation(() => Promise.resolve(new WebSocket("ws://127.0.0.1:" + upstreamPort)));
    const gateway = await startGateway();
    try {
      await createInferenceKey(gateway.keys);
      await Effect.runPromise(gateway.ledger.send({ type: "credit", wallet, detail: "deposit", amount: 100_000 }));
      const messages: Record<string, unknown>[] = [];
      const closed = new Promise<number>((resolve, reject) => {
        const client = new WebSocket(`ws://127.0.0.1:${gateway.port}/api/sonnely/v1/realtime?model=voxtral-mini-4b-realtime`, {
          headers: { authorization: "Bearer " + bearer },
        });
        client.on("message", (data) => {
          const event = JSON.parse((data as Buffer).toString("utf8")) as Record<string, unknown>;
          messages.push(event);
          if (event.type === "session.created") {
            client.send(JSON.stringify({ type: "input_audio_buffer.append", audio: Buffer.alloc(6_400).toString("base64") }));
            client.send(JSON.stringify({ type: "input_audio_buffer.commit" }));
          }
        });
        client.on("close", resolve);
        client.on("error", reject);
      });
      const closeCode = await closed;
      await vi.waitFor(async () => {
        const rows = (await Effect.runPromise(gateway.usage.get())).rows;
        expect(rows.length).toBeGreaterThan(0);
        expect(rows[0]?.status).not.toBe("Pending");
      }, { timeout: 3_000, interval: 20 });
      const rows = (await Effect.runPromise(gateway.usage.get())).rows;
      const ledgerRows = (await Effect.runPromise(gateway.ledger.get())).entries;
      return { closeCode, messages, rows, ledgerRows };
    } finally {
      await stopGateway(gateway);
      await new Promise<void>((resolve) => upstream.close(() => resolve()));
    }
  }

  // spec/app/gateway/realtime.md, "Story: Run a metered realtime transcription"
  it("answers a protocol error and settles proportionally when the upstream resets after commit", async () => {
    const run = await runCommittedSession((socket) => socket.terminate());
    expect(run.closeCode).toBe(1_011);
    const error = run.messages.find((event) => event.type === "error");
    expect(error).toBeDefined();
    expect(run.rows[0]).toMatchObject({ cost: 15, status: "Complete" });
    expect(run.ledgerRows.filter((entry) => entry.kind === "Charge")).toHaveLength(1);
  }, 10_000);

  // spec/app/gateway/realtime.md, "Story: Run a metered realtime transcription"
  it("answers a protocol error and settles proportionally when the upstream closes before done", async () => {
    const run = await runCommittedSession((socket) => socket.close(1_000));
    expect(run.closeCode).toBe(1_011);
    expect(run.messages.some((event) => event.type === "error")).toBe(true);
    expect(run.messages.some((event) => event.type === "transcription.done")).toBe(false);
    expect(run.rows[0]).toMatchObject({ cost: 15, status: "Complete" });
    expect(run.ledgerRows.filter((entry) => entry.kind === "Charge")).toHaveLength(1);
  }, 10_000);

  // spec/app/gateway/realtime.md, "Story: Run a metered realtime transcription"
  it("completes the transcription despite malformed upstream frames", async () => {
    const run = await runCommittedSession((socket) => {
      socket.send("this is not json");
      socket.send(JSON.stringify({ type: "transcription.delta", delta: "transcribed " }));
      socket.send(JSON.stringify({ type: "unexpected-garbage" }));
      socket.send(JSON.stringify({ type: "transcription.done", text: "transcribed hello" }));
    });
    expect(run.closeCode).toBe(1_000);
    expect(run.messages.some((event) => event.type === "transcription.done" && event.text === "transcribed hello")).toBe(true);
    expect(run.rows[0]).toMatchObject({ cost: 15, status: "Complete" });
  }, 10_000);

  // spec/app/gateway/realtime.md, "Story: Run a metered realtime transcription"
  it("settles committed audio exactly once when the client disconnects", async () => {
    process.env.TINFOIL_API_KEY = "provider-secret";
    const upstream = new WebSocketServer({ port: 0, host: "127.0.0.1" });
    await new Promise<void>((resolve) => upstream.on("listening", resolve));
    const upstreamPort = (upstream.address() as AddressInfo).port;
    upstream.on("connection", (socket) => socket.send(JSON.stringify({ type: "session.created" })));
    realtimeUpstream.open.mockImplementation(() => Promise.resolve(new WebSocket("ws://127.0.0.1:" + upstreamPort)));

    const gateway = await startGateway();
    try {
      await createInferenceKey(gateway.keys);
      await Effect.runPromise(gateway.ledger.send({ type: "credit", wallet, detail: "deposit", amount: 100_000 }));
      const closed = new Promise<number>((resolve, reject) => {
        const client = new WebSocket(`ws://127.0.0.1:${gateway.port}/api/sonnely/v1/realtime?model=voxtral-mini-4b-realtime`, {
          headers: { authorization: "Bearer " + bearer },
        });
        client.on("message", (data) => {
          const event = JSON.parse((data as Buffer).toString("utf8")) as Record<string, unknown>;
          if (event.type === "session.created") {
            client.send(JSON.stringify({ type: "input_audio_buffer.append", audio: Buffer.alloc(6_400).toString("base64") }));
            client.send(JSON.stringify({ type: "input_audio_buffer.commit" }));
            client.close();
          }
        });
        client.on("close", resolve);
        client.on("error", reject);
      });
      await closed;
      let rows = (await Effect.runPromise(gateway.usage.get())).rows;
      await vi.waitFor(async () => {
        rows = (await Effect.runPromise(gateway.usage.get())).rows;
        expect(rows[0]?.status).toBe("Complete");
      }, { timeout: 2_000, interval: 20 });
      const requests = (await Effect.runPromise(gateway.requests.get())).requests;
      const ledgerRows = (await Effect.runPromise(gateway.ledger.get())).entries;
      const key = (await Effect.runPromise(gateway.keys.get())).keys[0];
      expect(rows[0]).toMatchObject({ cost: 15, status: "Complete" });
      expect(requests[0]).toMatchObject({ status: "Complete", charged: 15 });
      expect(key?.spent).toBe(15);
      expect(ledgerRows.filter((entry) => entry.kind === "Charge" && entry.amount === 15)).toHaveLength(1);
    } finally {
      await stopGateway(gateway);
      await new Promise<void>((resolve) => upstream.close(() => resolve()));
    }
  }, 10_000);

});
