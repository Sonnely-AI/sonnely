import { ManagedRuntime } from "effect";
import { useSyncExternalStore } from "react";
import { machine as chatMachine, type Machine as ChatMachine } from "../../gen/app__console__chat.effect.vibe";
import { bindSessionWallet, type Remote } from "./remote.ts";

export type WorkspaceSession =
  | { tag: "SignedOut" }
  | {
      tag: "SignedIn";
      wallet: string;
      sessions?: Array<{ digest: string; createdAt: number; expiresAt: number; state: string; current: boolean }>;
    };

export interface PrivateChatSession {
  readonly key: string;
  readonly runtime: ManagedRuntime.ManagedRuntime<ChatMachine, never>;
  readonly signal: AbortSignal;
}

type HeldChat = PrivateChatSession & { readonly release: () => void };

export type SessionSnapshot = Remote<WorkspaceSession> & {
  refresh: () => Promise<WorkspaceSession | undefined>;
  privateChat?: PrivateChatSession;
};

// spec/app/session.md, "Only an active session can sign out"; spec/app/console/index.md, "The chat-history choice toggles"
function holdChat(key: string): HeldChat {
  const runtime = ManagedRuntime.make(chatMachine());
  const lifetime = new AbortController();
  return {
    key,
    runtime,
    signal: lifetime.signal,
    release: () => {
      lifetime.abort();
      void runtime.dispose();
    },
  };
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
  const privateChat = previous?.key === login ? previous : login ? holdChat(login) : undefined;
  current = { ...current, state, error, privateChat };
  if (previous !== privateChat) previous?.release();
  if (state !== undefined) {
    bindSessionWallet(signedIn?.wallet);
    rekeyStream(login);
  }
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
      publish(current.state, cause instanceof Error ? cause.message : "session request failed");
    }
    return undefined;
  }
}

async function send(input: unknown) {
  if ((input as { type?: string })?.type !== "signOut") return false;
  try {
    const response = await fetch("/api/session/signout", { method: "POST" });
    if (!response.ok) throw new Error(`sign out failed (HTTP ${response.status})`);
    refreshGeneration += 1;
    publish({ tag: "SignedOut" });
    await refresh();
    return true;
  } catch (cause) {
    publish(current.state, cause instanceof Error ? cause.message : "sign out failed");
    return false;
  }
}

function openStream() {
  void refresh();
  const opened = new EventSource("/api/session/stream");
  source = opened;
  opened.onmessage = (message) => {
    if (source !== opened) return;
    try {
      publish(JSON.parse(String(message.data)) as WorkspaceSession, undefined);
    } catch {
      publish(current.state, "stream snapshot malformed");
    }
  };
  opened.onerror = () => {
    if (source === opened) publish(current.state, "stream disconnected");
  };
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!source) openStream();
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
