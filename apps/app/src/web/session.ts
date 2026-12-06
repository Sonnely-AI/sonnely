import { apiErrorMessage } from "./api-error.ts";
import { ManagedRuntime } from "effect";
import { useSyncExternalStore } from "react";
import { machine as chatMachine, type Machine as ChatMachine } from "../../gen/app__console__chat.effect.vibe";
import { parseSession, type WorkspaceSession } from "../session-view.vibe";
import { browserJson, subscribeChannel, subscribeEvents } from "./browser-transport.vibe";
import { bindSessionWallet, suspendSessionWallet, type Remote } from "./remote.ts";

export type { WorkspaceSession } from "../session-view.vibe";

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

export type SessionCommandResult = { ok: true } | { ok: false; error: string };

// spec/app/session.md, "Only an active session can sign out"; spec/app/console/index.md, "The chat-history choice toggles"
function holdChat(key: string, digest: string | undefined, runtime = ManagedRuntime.make(chatMachine())): HeldChat {
  const controller = new AbortController();
  return { key, digest, runtime, controller, signal: controller.signal };
}

function parseCommandAnswer(value: unknown): { ok: boolean; error?: string } | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const answer = value as { ok?: unknown; error?: unknown };
  if (typeof answer.ok !== "boolean" || (answer.error !== undefined && typeof answer.error !== "string")) return undefined;
  return { ok: answer.ok, ...(typeof answer.error === "string" ? { error: answer.error } : {}) };
}

async function readSession(): Promise<WorkspaceSession> {
  const response = await browserJson("/api/session");
  if (!response.ok) throw new Error(`session request failed (HTTP ${response.status})`);
  const session = parseSession(response.value);
  if (!session) throw new Error("session snapshot malformed");
  return session;
}

let current: SessionSnapshot & { privateChat?: HeldChat };
const listeners = new Set<() => void>();
let source: (() => void) | undefined;
let refreshGeneration = 0;
let channel: ReturnType<typeof subscribeChannel> | undefined;
const sessionChanged = "changed";

// spec/app/session.md, "Only an active session can sign out"
let streamLogin: string | undefined;
let streamBound = false;

function rekeyStream(login: string | undefined) {
  const changed = streamBound && streamLogin !== login;
  streamLogin = login;
  streamBound = true;
  if (!changed || !source) return;
  source();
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
  if (typeof input !== "object" || input === null || !("type" in input) || input.type !== "signOut") return false;
  try {
    const response = await browserJson("/api/session/signout", { method: "POST" });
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
  const opened = subscribeEvents("/api/session/stream", {
    message: (message) => {
      if (source !== opened) return;
      try {
        const session = parseSession(JSON.parse(message));
        if (session) publish(session, undefined);
        else reportSessionError("stream snapshot malformed");
      } catch {
        reportSessionError("stream snapshot malformed");
      }
    },
    error: () => {
      if (source === opened) reportSessionError("stream disconnected");
    },
  });
  source = opened;
}

function revalidateSession() {
  source?.();
  source = undefined;
  current = { ...current, state: undefined, error: undefined, revalidating: true };
  current.privateChat?.controller.abort();
  suspendSessionWallet();
  listeners.forEach((listener) => listener());
  void refresh();
}

function openSessionChannel() {
  channel ??= subscribeChannel("sonnely-session", (message) => {
    if (message === sessionChanged) revalidateSession();
  });
}

export function notifySessionChange() {
  channel?.post(sessionChanged);
}

export async function revokeSession(digest: string): Promise<SessionCommandResult> {
  try {
    const response = await browserJson("/api/session/revoke", { method: "POST", value: { digest } });
    if (!response.ok) return { ok: false, error: apiErrorMessage(response.value) ?? `session revocation failed (HTTP ${response.status})` };
    const answer = parseCommandAnswer(response.value);
    if (!answer) return { ok: false, error: "The session service returned an unreadable answer." };
    if (!answer.ok) return { ok: false, error: answer.error ?? `session revocation failed (HTTP ${response.status})` };
    await refresh();
    return { ok: true };
  } catch (cause) {
    return { ok: false, error: cause instanceof Error ? cause.message : "The session could not be revoked." };
  }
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
      source?.();
      source = undefined;
      channel?.close();
      channel = undefined;
    }
  };
}

current = { state: undefined, send, error: undefined, refresh };

export function useSession(): SessionSnapshot {
  return useSyncExternalStore(subscribe, () => current, () => current);
}
