import { ManagedRuntime } from "effect";
import { useSyncExternalStore } from "react";
import { machine as chatMachine, type Machine as ChatMachine } from "../../gen/app__console__chat.effect.vibe";
import { bindSessionWallet, suspendSessionWallet, type Remote } from "./remote.ts";

export type WorkspaceSession =
  | { tag: "SignedOut" }
  | {
      tag: "SignedIn";
      wallet: string;
      sessions?: Array<{ digest: string; createdAt: number; expiresAt: number; state: string; current: boolean }>;
    };

export interface PrivateChatSession {
  readonly key: string;
  readonly digest: string | undefined;
  readonly runtime: ManagedRuntime.ManagedRuntime<ChatMachine, never>;
  readonly signal: AbortSignal;
}

type HeldChat = PrivateChatSession & { readonly controller: AbortController };

export type SessionSnapshot = Remote<WorkspaceSession> & {
  refresh: () => Promise<WorkspaceSession | undefined>;
  privateChat?: PrivateChatSession;
  revalidating?: boolean;
};

// spec/app/session.md, "Only an active session can sign out"; spec/app/console/index.md, "The chat-history choice toggles"
function holdChat(key: string, digest: string | undefined, runtime = ManagedRuntime.make(chatMachine())): HeldChat {
  const controller = new AbortController();
  return { key, digest, runtime, controller, signal: controller.signal };
}

async function readSession(): Promise<WorkspaceSession> {
  const response = await fetch("/api/session", { cache: "no-store" });
  if (!response.ok) throw new Error(`session request failed (HTTP ${response.status})`);
  return (await response.json()) as WorkspaceSession;
}

let current: SessionSnapshot & { privateChat?: HeldChat };
const listeners = new Set<() => void>();
let source: EventSource | undefined;
let refreshGeneration = 0;
let channel: BroadcastChannel | undefined;
const sessionChanged = "changed";

// spec/app/session.md, "Only an active session can sign out"
let streamLogin: string | undefined;
let streamBound = false;

function rekeyStream(login: string | undefined) {
  const changed = streamBound && streamLogin !== login;
  streamLogin = login;
  streamBound = true;
  if (!changed || !source) return;
  source.close();
  source = undefined;
  if (listeners.size > 0) openStream();
}

function publish(state?: WorkspaceSession, error?: string) {
  const signedIn = state?.tag === "SignedIn" ? state : undefined;
  const digest = signedIn?.sessions?.find((session) => session.current)?.digest;
  const login = signedIn && JSON.stringify([signedIn.wallet, digest]);
  const previous = current.privateChat;
  let privateChat: HeldChat | undefined;
  if (login) {
    privateChat = previous?.key === login
      ? previous.signal.aborted ? holdChat(login, digest, previous.runtime) : previous
      : holdChat(login, digest);
  }
  current = { ...current, state, error, privateChat, revalidating: false };
  if (previous && previous.runtime !== privateChat?.runtime) {
    previous.controller.abort();
    void previous.runtime.dispose();
  }
  if (state !== undefined) {
    bindSessionWallet(signedIn?.wallet);
    rekeyStream(login);
  }
  listeners.forEach((listener) => listener());
}

function reportSessionError(error: string) {
  if (!current.revalidating) {
    publish(current.state, error);
    return;
  }
  current = { ...current, error };
  listeners.forEach((listener) => listener());
}

async function refresh(): Promise<WorkspaceSession | undefined> {
  const generation = ++refreshGeneration;
  try {
    const state = await readSession();
    if (generation === refreshGeneration) publish(state, undefined);
    return state;
  } catch (cause) {
    if (generation === refreshGeneration) {
      reportSessionError(cause instanceof Error ? cause.message : "session request failed");
    }
    return undefined;
  } finally {
    if (generation === refreshGeneration && !source && listeners.size > 0) connectStream();
  }
}

async function send(input: unknown) {
  if ((input as { type?: string })?.type !== "signOut") return false;
  try {
    const response = await fetch("/api/session/signout", { method: "POST" });
    if (!response.ok) throw new Error(`sign out failed (HTTP ${response.status})`);
    refreshGeneration += 1;
    publish({ tag: "SignedOut" });
    notifySessionChange();
    await refresh();
    return true;
  } catch (cause) {
    reportSessionError(cause instanceof Error ? cause.message : "sign out failed");
    return false;
  }
}

function openStream() {
  void refresh();
  connectStream();
}

function connectStream() {
  const opened = new EventSource("/api/session/stream");
  source = opened;
  opened.onmessage = (message) => {
    if (source !== opened) return;
    try {
      publish(JSON.parse(String(message.data)) as WorkspaceSession, undefined);
    } catch {
      reportSessionError("stream snapshot malformed");
    }
  };
  opened.onerror = () => {
    if (source === opened) reportSessionError("stream disconnected");
  };
}

function revalidateSession() {
  source?.close();
  source = undefined;
  current = { ...current, state: undefined, error: undefined, revalidating: true };
  current.privateChat?.controller.abort();
  suspendSessionWallet();
  listeners.forEach((listener) => listener());
  void refresh();
}

function openSessionChannel() {
  if (channel || typeof window === "undefined" || typeof window.BroadcastChannel !== "function") return;
  channel = new window.BroadcastChannel("sonnely-session");
  channel.onmessage = (event) => {
    if (event.data === sessionChanged) revalidateSession();
  };
}

export function notifySessionChange() {
  channel?.postMessage(sessionChanged);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  openSessionChannel();
  if (!source && listeners.size === 1) {
    if (current.revalidating) revalidateSession();
    else openStream();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      source?.close();
      source = undefined;
    }
  };
}

current = { state: undefined, send, error: undefined, refresh };

export function useSession(): SessionSnapshot {
  return useSyncExternalStore(subscribe, () => current, () => current);
}
