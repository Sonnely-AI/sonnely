// spec/app/session.md, "Only an active session can sign out"
// @vitest-environment happy-dom
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { initial as adminInitial, type Registry } from "../gen/app__admin.ts";
import { initial as consoleInitial } from "../gen/app__console.ts";
import type { Team } from "../gen/app__teams.ts";
import type { Remote } from "../src/web/remote.ts";
import type { SessionSnapshot, WorkspaceSession } from "../src/web/session.ts";

const walletA = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";
const walletB = "DjVE6JNiYq52M37YLBjLvDSMaVG9eRQFRkPRCPwdJnn";
const team = {
  id: "team-a",
  name: "Team A",
  members: [{ wallet: walletA, role: "Owner" }],
  invites: [],
  projects: [],
} satisfies Team;
const roots = new Set<ReturnType<typeof createRoot>>();

class FakeEventSource {
  static readonly CLOSED = 2;
  static instances: FakeEventSource[] = [];
  readonly url: string;
  closed = false;
  onmessage: ((message: { data: string }) => void) | null = null;
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(url: string) {
    this.url = url;
    FakeEventSource.instances.push(this);
  }
  close() {
    this.closed = true;
  }
  get readyState() {
    return this.closed ? FakeEventSource.CLOSED : 0;
  }
  disconnect() {
    this.close();
    this.onerror?.();
  }
  emit(data: unknown) {
    this.onmessage?.({ data: JSON.stringify(data) });
  }
}

function signedIn(wallet: string): WorkspaceSession {
  return { tag: "SignedIn", wallet };
}

function machineSources(urlPrefix: string) {
  return FakeEventSource.instances.filter((instance) => instance.url.startsWith(urlPrefix));
}

async function settle() {
  await act(async () => {});
}

async function renderProbe() {
  vi.resetModules();
  FakeEventSource.instances = [];
  const remote = await import("../src/web/remote.ts");
  const sessionModule = await import("../src/web/session.ts");
  let session: SessionSnapshot | undefined;
  let teams: Remote<{ teams?: unknown[] }> | undefined;
  let settings: Remote<{ name: string }> | undefined;
  let usage: Remote<{ rows?: unknown[] }> | undefined;
  let admin: Remote<Registry | null> | undefined;
  function Probe() {
    session = sessionModule.useSession();
    teams = remote.useRemote("teams");
    settings = remote.useRemote("console");
    usage = remote.useRemote("usage");
    admin = remote.useRemote("admin");
    return null;
  }
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  roots.add(root);
  act(() => {
    root.render(<Probe />);
  });
  await settle();
  return {
    session: () => session!,
    teams: () => teams!,
    settings: () => settings!,
    usage: () => usage!,
    admin: () => admin!,
  };
}

describe("session-bound streams (spec/app/session.md, \"Only an active session can sign out\")", () => {
  let sessionState: WorkspaceSession = signedIn(walletA);

  afterEach(() => {
    for (const root of roots) act(() => root.unmount());
    roots.clear();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  function stubTransport(replyToMachine = () => Promise.resolve(Response.json({ ok: true }))) {
    sessionState = signedIn(walletA);
    vi.stubGlobal("EventSource", FakeEventSource);
    vi.stubGlobal("fetch", (input: unknown, init?: RequestInit) => {
      const url = new URL(String(input), location.href).pathname;
      if (url === "/api/session/signout") {
        sessionState = { tag: "SignedOut" };
        return Promise.resolve(Response.json({ ok: true }));
      }
      if (url === "/api/session") return Promise.resolve(Response.json(sessionState));
      if (init?.method === "POST") return replyToMachine();
      return Promise.resolve(new Response("not found", { status: 404 }));
    });
  }

  // spec/app/session.md, "Only an active session can sign out"
  it("closes every machine stream and drops machine state on sign-out", async () => {
    stubTransport();
    const probe = await renderProbe();
    expect(machineSources("/api/machines/stream").length).toBe(1);
    const multiplexed = machineSources("/api/machines/stream")[0];
    const usageStream = machineSources("/api/machines/usage/stream")[0];
    const sessionStream = machineSources("/api/session/stream")[0];
    act(() => sessionStream.emit({ tag: "SignedIn", wallet: 42 }));
    expect({ session: probe.session().state, error: probe.session().error })
      .toEqual({ session: signedIn(walletA), error: "stream snapshot malformed" });
    act(() => {
      multiplexed.emit({ machine: "teams", state: { teams: [team] } });
      multiplexed.emit({ machine: "teams", state: { teams: [{ id: "incomplete" }] } });
      multiplexed.emit({ machine: "admin", state: adminInitial });
      usageStream.emit({ rows: [] });
      usageStream.emit({ rows: ["malformed"] });
    });
    expect(probe.teams().state).toEqual({ teams: [team] });
    expect(probe.usage().state).toEqual({ rows: [] });
    expect(probe.admin().state).toEqual(adminInitial);
    act(() => multiplexed.emit({ machine: "admin", state: null }));
    expect(probe.admin().state).toBeNull();

    await act(async () => {
      await probe.session().send({ type: "signOut" });
    });
    await settle();

    expect({
      multiplexedClosed: multiplexed.closed,
      stateAfterSignOut: probe.teams().state,
      sessionTag: probe.session().state?.tag,
    }).toEqual({ multiplexedClosed: true, stateAfterSignOut: undefined, sessionTag: "SignedOut" });
  });

  // spec/app/session.md, "Only an active session can sign out"
  it("discards a prior wallet's streams and pending replies when a different wallet signs in", async () => {
    const delayedOk = Promise.withResolvers<Response>();
    const delayedFailure = Promise.withResolvers<Response>();
    const delayedReplies = [delayedOk.promise, delayedFailure.promise];
    const currentWalletState = { ...consoleInitial, name: "Current wallet" };
    let responseState: unknown = currentWalletState;
    stubTransport(() => delayedReplies.shift() ?? Promise.resolve(Response.json({ ok: true, state: responseState })));
    const probe = await renderProbe();
    const priorChat = probe.session().privateChat;
    const oldSaved = probe.settings().send({ type: "saveProfile", name: "Prior wallet" });
    const oldFailed = probe.settings().send({ type: "saveProfile", name: "Prior retry" });
    const multiplexed = machineSources("/api/machines/stream")[0];
    const sessionStream = machineSources("/api/session/stream")[0];
    const oldUsageStream = machineSources("/api/machines/usage/stream")[0];
    act(() => {
      multiplexed.emit({ machine: "teams", state: { teams: [team] } });
    });
    expect(probe.teams().state?.teams?.length).toBe(1);

    vi.useFakeTimers();
    act(() => oldUsageStream.disconnect());
    await act(async () => vi.advanceTimersByTimeAsync(500));
    sessionState = signedIn(walletB);
    await act(async () => {
      await probe.session().refresh();
    });
    await settle();

    const reopened = machineSources("/api/machines/stream").filter((instance) => !instance.closed);
    const sessionReopened = machineSources("/api/session/stream").filter((instance) => !instance.closed);
    act(() => sessionStream.emit(signedIn(walletA)));
    const nextChat = probe.session().privateChat;
    expect({
      priorChatEnded: priorChat?.signal.aborted,
      nextChatOwnsSession: nextChat !== undefined && nextChat !== priorChat && !nextChat.signal.aborted,
      oldMultiplexedClosed: multiplexed.closed,
      oldSessionStreamClosed: sessionStream.closed,
      reopenedIsNew: reopened.length === 1 && reopened[0] !== multiplexed,
      sessionReopenedIsNew: sessionReopened.length === 1 && sessionReopened[0] !== sessionStream,
      stateDropped: probe.teams().state,
      wallet: (() => {
        const state = probe.session().state;
        return state?.tag === "SignedIn" ? state.wallet : undefined;
      })(),
    }).toEqual({
      priorChatEnded: true,
      nextChatOwnsSession: true,
      oldMultiplexedClosed: true,
      oldSessionStreamClosed: true,
      reopenedIsNew: true,
      sessionReopenedIsNew: true,
      stateDropped: undefined,
      wallet: walletB,
    });

    await act(async () => {
      expect(await probe.settings().send({ type: "saveProfile", name: "Current wallet" })).toBe(true);
      responseState = { name: true };
      expect(await probe.settings().send({ type: "saveProfile", name: "Current wallet" })).toBe(true);
    });
    await act(async () => {
      delayedOk.resolve(Response.json({ ok: true, state: { name: "Prior wallet" } }));
      delayedFailure.reject(new Error("Prior wallet request failed"));
      expect(await Promise.all([oldSaved, oldFailed])).toEqual([false, false]);
    });
    expect({ state: probe.settings().state, error: probe.settings().error }).toEqual({
      state: currentWalletState, error: undefined,
    });

    const newUsageStream = machineSources("/api/machines/usage/stream").at(-1);
    expect(newUsageStream).toBeDefined();
    expect(newUsageStream).not.toBe(oldUsageStream);
    act(() => oldUsageStream.emit({ rows: [{ id: "prior-wallet" }] }));
    expect(probe.usage().state).toBeUndefined();
    act(() => newUsageStream?.disconnect());
    await act(async () => vi.advanceTimersByTimeAsync(500));
    expect(machineSources("/api/machines/usage/stream")).toHaveLength(2);
    await act(async () => vi.advanceTimersByTimeAsync(500));
    expect(machineSources("/api/machines/usage/stream")).toHaveLength(3);

    act(() => machineSources("/api/machines/usage/stream").at(-1)?.disconnect());
    await act(async () => vi.advanceTimersByTimeAsync(1000));
    expect(machineSources("/api/machines/usage/stream")).toHaveLength(3);
    await act(async () => vi.advanceTimersByTimeAsync(1000));
    expect(machineSources("/api/machines/usage/stream")).toHaveLength(4);

    const recovered = machineSources("/api/machines/usage/stream").at(-1);
    act(() => {
      recovered?.onopen?.();
      recovered?.disconnect();
    });
    await act(async () => vi.advanceTimersByTimeAsync(1000));
    expect(machineSources("/api/machines/usage/stream")).toHaveLength(5);
  });
});
