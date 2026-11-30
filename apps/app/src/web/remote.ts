import { useCallback, useSyncExternalStore } from "react";
import { z } from "zod";
import { scheduleAfter } from "./schedule.vibe";

export interface Remote<T> {
  state: T | undefined;
  receivedAt?: number | undefined;
  send: (input: unknown, expectedWallet?: string) => Promise<boolean>;
  error: string | undefined;
}

interface MachineSnapshot {
  state: unknown;
  receivedAt: number | undefined;
  error: string | undefined;
}

const base = (name: string) => `/api/machines/${name}`;
const emptySnapshot: MachineSnapshot = { state: undefined, receivedAt: undefined, error: undefined };

const frameSchema = z.object({
  machine: z.string(),
  state: z.unknown(),
});

const postAnswerSchema = z.looseObject({
  ok: z.boolean(),
  error: z.string().optional(),
  state: z.unknown().optional(),
});

const writeAnswerStateVisible = new Set(["console", "console__chat", "console__logs", "console__batch", "workspace-keys"]);

type MachineFrame = z.infer<typeof frameSchema>;

const machineSnapshots = new Map<string, MachineSnapshot>();
const machineListeners = new Map<string, Set<() => void>>();
const multiplexed = Symbol("multiplexed");
type StreamKey = string | typeof multiplexed;
type Connection =
  | { kind: "streaming"; source: EventSource }
  | { kind: "backoff"; cancel: () => void };
const connections = new Map<StreamKey, Connection>();
const scopedMachines = new Set(["workspace-keys", "usage"]);
let streamError: string | undefined;

function parseFrame(raw: string): MachineFrame | undefined {
  try {
    const parsed = frameSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

function machineSnapshot(name: string): MachineSnapshot {
  return machineSnapshots.get(name) ?? emptySnapshot;
}

function updateMachine(name: string, update: Partial<Pick<MachineSnapshot, "state" | "error">>) {
  const current = machineSnapshot(name);
  const next = { ...current, ...update };
  if (next.state === current.state && next.error === current.error) return;
  if (next.state !== current.state) next.receivedAt = next.state === undefined ? undefined : Date.now();
  machineSnapshots.set(name, next);
  for (const notify of machineListeners.get(name) ?? []) notify();
}

function setStreamError(next: string | undefined) {
  if (streamError === next) return;
  streamError = next;
  for (const name of machineListeners.keys()) {
    const current = machineSnapshot(name).error;
    if (next !== undefined || current === "stream disconnected") updateMachine(name, { error: next });
  }
}

function publish(frame: MachineFrame) {
  updateMachine(frame.machine, { state: frame.state });
}

function connectionKey(name: string): StreamKey {
  return scopedMachines.has(name) ? name : multiplexed;
}

function hasListeners(key: StreamKey): boolean {
  return key === multiplexed
    ? [...machineListeners.keys()].some((name) => connectionKey(name) === key)
    : machineListeners.has(key);
}

function openConnection(key: StreamKey, previousDelay = 0) {
  if (walletSuspended || connections.has(key)) return;
  const next = new EventSource(key === multiplexed ? "/api/machines/stream" : `${base(key)}/stream`);
  const live: Connection = { kind: "streaming", source: next };
  connections.set(key, live);
  const current = () => connections.get(key) === live;
  const setError = (error: string | undefined) => {
    if (key === multiplexed) setStreamError(error);
    else updateMachine(key, { error });
  };

  next.onopen = () => {
    if (!current()) return;
    previousDelay = 0;
    setError(undefined);
  };
  next.onmessage = (message) => {
    if (!current()) return;
    if (key === multiplexed) {
      const frame = parseFrame(String(message.data));
      if (frame) publish(frame);
      return;
    }
    try {
      updateMachine(key, { state: JSON.parse(String(message.data)) });
    } catch {
      return;
    }
  };
  next.onerror = () => {
    if (!current()) return;
    if (next.readyState === EventSource.CLOSED) {
      const delay = Math.min(Math.max(previousDelay * 2, 1000), 30_000);
      const pending: Connection = {
        kind: "backoff",
        cancel: scheduleAfter(delay, () => {
          if (connections.get(key) !== pending) return;
          connections.delete(key);
          if (hasListeners(key)) openConnection(key, delay);
        }),
      };
      connections.set(key, pending);
    }
    setError("stream disconnected");
  };
}

function closeConnection(key: StreamKey) {
  const connection = connections.get(key);
  connections.delete(key);
  if (connection?.kind === "streaming") connection.source.close();
  else connection?.cancel();
  if (key === multiplexed) streamError = undefined;
}

function closeStreams() {
  for (const key of connections.keys()) closeConnection(key);
}

function openStreams() {
  if (hasListeners(multiplexed)) openConnection(multiplexed);
  for (const name of machineListeners.keys()) if (scopedMachines.has(name)) openConnection(name);
}

// spec/app/session.md, "Only an active session can sign out"
let boundWallet: string | undefined;
let walletBound = false;
let walletSuspended = false;
let walletGeneration = 0;

export function bindSessionWallet(wallet: string | undefined) {
  if (walletBound && boundWallet !== wallet) {
    walletGeneration += 1;
    closeStreams();
    machineSnapshots.clear();
    for (const listeners of machineListeners.values()) {
      for (const notify of listeners) notify();
    }
  }
  boundWallet = wallet;
  walletBound = true;
  walletSuspended = false;
  openStreams();
}

export function suspendSessionWallet() {
  walletSuspended = true;
  walletGeneration += 1;
  closeStreams();
  machineSnapshots.clear();
  for (const listeners of machineListeners.values()) {
    for (const notify of listeners) notify();
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", closeStreams);
  window.addEventListener("pageshow", openStreams);
}

function subscribeMachine(name: string, notify: () => void) {
  const key = connectionKey(name);
  const listeners = machineListeners.get(name) ?? new Set<() => void>();
  listeners.add(notify);
  machineListeners.set(name, listeners);
  if (key === multiplexed && streamError !== undefined) updateMachine(name, { error: streamError });
  openConnection(key);
  return () => {
    listeners.delete(notify);
    if (listeners.size === 0) {
      machineListeners.delete(name);
      if (!hasListeners(key)) closeConnection(key);
    }
  };
}

export function reconnectMachine(name: string) {
  updateMachine(name, { error: undefined });
  const key = connectionKey(name);
  closeConnection(key);
  if (hasListeners(key)) openConnection(key);
}

export async function readRemoteState<T>(name: string, wallet: string, parse: (input: unknown) => T | undefined) {
  const generation = walletGeneration;
  if (walletSuspended || boundWallet !== wallet) return undefined;
  const response = await fetch(base(name), { cache: "no-store" });
  if (!response.ok) return undefined;
  const state: unknown = await response.json();
  return generation === walletGeneration ? parse(state) : undefined;
}

export function useRemote<T>(name: string, chatDigest?: string): Remote<T> {
  const subscribe = useCallback((notify: () => void) => subscribeMachine(name, notify), [name]);
  const snapshot = useSyncExternalStore(subscribe, () => machineSnapshot(name), () => emptySnapshot);

  const send = useCallback(
    async (input: unknown, expectedWallet?: string) => {
      if (walletSuspended || (expectedWallet !== undefined && expectedWallet !== boundWallet)) return false;
      const generation = walletGeneration;
      try {
        const response = await fetch(base(name), {
          method: "POST",
          headers: { "content-type": "application/json", ...(chatDigest ? { "x-sonnely-chat-session": chatDigest } : {}) },
          body: JSON.stringify(input),
        });
        const parsed = postAnswerSchema.safeParse(await response.json().catch(() => undefined));
        if (generation !== walletGeneration) return false;
        const answer = parsed.success ? parsed.data : undefined;
        if (!answer?.ok) {
          updateMachine(name, { error: answer?.error ?? `request failed (HTTP ${response.status})` });
          return false;
        }
        updateMachine(name, writeAnswerStateVisible.has(name) && answer.state !== undefined ? { state: answer.state, error: undefined } : { error: undefined });
        return true;
      } catch (cause) {
        if (generation !== walletGeneration) return false;
        updateMachine(name, { error: cause instanceof Error ? cause.message : "request failed" });
        return false;
      }
    },
    [name, chatDigest],
  );

  return { state: snapshot.state as T | undefined, receivedAt: snapshot.receivedAt, send, error: snapshot.error };
}
