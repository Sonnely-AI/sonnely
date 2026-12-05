// spec/app/console/chat.md, "Story: Converse with a model"
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { Deferred, Effect, Exit, Layer, Scope } from "effect";
import * as KeyValueStore from "effect/persistence/KeyValueStore";
import type { Driver, Options } from "../../gen/app__console__chat.conformance.ts";
import type { Chat } from "../../gen/app__console__chat.ts";
import { adminState } from "../../src/api/admin.vibe";
import { billingState } from "../../src/api/billing.vibe";
import { chatApi } from "../../src/api/console/chat.vibe";
import { batchMachine, gatewayState } from "../../src/api/gateway.vibe";
import { keys } from "../../src/api/keys.vibe";
import { sessionApi, sessionState } from "../../src/api/session.vibe";
import { teams } from "../../src/api/teams.vibe";
import { usage } from "../../src/api/usage.vibe";
import { fleetLive } from "../../src/fleet.vibe";
import { listening, serve } from "../../src/serve.vibe";
import { signIn } from "../session-transport.ts";

type RunningTransport = {
  server: Server;
  scope: Scope.Closeable;
  port: number;
};

type Credentials = {
  cookie: string;
  digest: string;
};

const stateLayer = Layer.provideMerge(
  Layer.mergeAll(sessionState, adminState, billingState, gatewayState, batchMachine(), keys, usage, teams, fleetLive),
  KeyValueStore.layerMemory,
);

async function postChat(origin: string, credentials: Credentials | undefined, input: unknown) {
  return fetch(`${origin}/api/machines/console__chat`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(credentials ? { cookie: credentials.cookie, "x-sonnely-chat-session": credentials.digest } : {}),
    },
    body: JSON.stringify(input),
  });
}

async function step<T>(name: string, run: () => Promise<T>) {
  try {
    return await run();
  } catch (error) {
    throw new Error(`Transport boundary ${name}`, { cause: error });
  }
}

async function assertStreamLifecycle(origin: string) {
  const session = await step("sign-in", () => signIn(origin));
  const credentials = { cookie: session.cookie, digest: session.digest };
  const response = await step("open stream", () => fetch(`${origin}/api/machines/console__chat/stream`, {
    headers: { cookie: session.cookie },
    signal: AbortSignal.timeout(4_000),
  }));
  if (response.status !== 200) throw new Error(`Authenticated chat stream answered ${response.status}`);
  if (response.body == null) throw new Error("Authenticated chat stream had no body");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const sent = await step("write machine event", () => postChat(origin, credentials, { type: "pickModel", model: "stream-lifecycle-model" }));
  if (sent.status !== 200) throw new Error(`Stream lifecycle event answered ${sent.status}`);
  let frames = "";
  while (!frames.includes('"model":"stream-lifecycle-model"')) {
    const next = await step("read machine frame", () => reader.read());
    if (next.done) throw new Error("Chat stream ended before the machine transition");
    frames += decoder.decode(next.value, { stream: true });
  }
  const signedOut = await step("sign out", () => fetch(`${origin}/api/session/signout`, {
    method: "POST",
    headers: { origin, cookie: session.cookie },
  }));
  if (signedOut.status !== 200) throw new Error(`Stream lifecycle sign-out answered ${signedOut.status}`);
  for (;;) {
    const next = await step("read terminal frame", () => reader.read());
    if (next.done) return;
  }
}

async function assertTransportBoundary(port: number) {
  const origin = `http://127.0.0.1:${port}`;
  const anonymous = await postChat(origin, undefined, { type: "newChat" });
  if (anonymous.status !== 401) throw new Error(`Anonymous machine write answered ${anonymous.status}`);
  const wrongType = await fetch(`${origin}/api/machines/console__chat`, {
    method: "POST",
    headers: { "content-type": "text/plain" },
    body: "not json",
  });
  if (wrongType.status !== 415) throw new Error(`Non-JSON machine write answered ${wrongType.status}`);
  const anonymousStream = await fetch(`${origin}/api/machines/console__chat/stream`);
  if (anonymousStream.status !== 401) throw new Error(`Anonymous machine stream answered ${anonymousStream.status}`);
  await assertStreamLifecycle(origin);
}

async function startTransport(): Promise<RunningTransport> {
  const server = createServer();
  const listener = listening(0, () => server);
  const api = Layer.mergeAll(chatApi, sessionApi);
  const webRoot = fileURLToPath(new URL("../src/web", import.meta.url));
  const transportLayer = serve(webRoot, listener, api, stateLayer);
  const program = Effect.gen(function* () {
    const scope = yield* Scope.make();
    const started = yield* Deferred.make<void>();
    const serving = Effect.gen(function* () {
      yield* Deferred.succeed(started, undefined);
      return yield* Effect.never;
    }).pipe(Effect.provide(transportLayer));
    yield* Effect.forkIn(serving, scope);
    yield* Deferred.await(started);
    const address = server.address() as AddressInfo;
    return { server, scope, port: address.port } satisfies RunningTransport;
  });
  const running = await Effect.runPromise(program);
  await assertTransportBoundary(running.port);
  return running;
}

async function stopTransport(running: RunningTransport) {
  await Effect.runPromise(Scope.close(running.scope, Exit.void));
}

let running: RunningTransport | undefined;
const credentialsByKey = new Map<string, Credentials>();

async function transport() {
  running ??= await startTransport();
  return running;
}

async function credentials(key: string) {
  const found = credentialsByKey.get(key);
  if (found) return found;
  const current = await transport();
  const session = await signIn(`http://127.0.0.1:${current.port}`);
  const credentials = { cookie: session.cookie, digest: session.digest };
  credentialsByKey.set(key, credentials);
  return credentials;
}

async function send(key: string, input: unknown) {
  const current = await transport();
  const response = await postChat(`http://127.0.0.1:${current.port}`, await credentials(key), input);
  if (response.status === 200) return "accepted" as const;
  if (response.status === 400 || response.status === 403 || response.status === 409) return "refused" as const;
  throw new Error(`Machine transport answered ${response.status}: ${await response.text()}`);
}

type TransportDriver = Driver<unknown> & { [Symbol.asyncDispose](): Promise<void> };

const conformanceKeys = ["wallet-a", "wallet-b"];
const initialModel = "deepseek-ai/DeepSeek-V4.1-Flash-1017";

export const driver: TransportDriver = {
  async reset() {
    const current = await transport();
    const origin = `http://127.0.0.1:${current.port}`;
    for (const key of conformanceKeys) {
      const session = await credentials(key);
      const cleared = await postChat(origin, session, { type: "clearAll" });
      if (cleared.status !== 200) throw new Error(`Machine reset answered ${cleared.status}`);
      const observed = await fetch(`${origin}/api/machines/console__chat`, {
        headers: { cookie: session.cookie, "x-sonnely-chat-session": session.digest },
      });
      if (observed.status !== 200) throw new Error(`Machine reset observation answered ${observed.status}`);
      const state = await observed.json() as Chat;
      if (state.model === initialModel) continue;
      const restored = await postChat(origin, session, { type: "pickModel", model: initialModel });
      if (restored.status !== 200) throw new Error(`Machine model reset answered ${restored.status}`);
    }
  },
  dispatch: send,
  receive: send,
  async observe(key) {
    const current = await transport();
    const session = await credentials(key);
    const response = await fetch(`http://127.0.0.1:${current.port}/api/machines/console__chat`, {
      headers: { cookie: session.cookie, "x-sonnely-chat-session": session.digest },
    });
    if (response.status !== 200) throw new Error(`Machine observation answered ${response.status}`);
    return await response.json() as unknown;
  },
  async [Symbol.asyncDispose]() {
    const current = running;
    running = undefined;
    credentialsByKey.clear();
    if (current) await stopTransport(current);
  },
};

export const options: Options<Chat> = {
  keys: conformanceKeys,
};
