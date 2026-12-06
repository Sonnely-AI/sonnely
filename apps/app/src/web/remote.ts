import { useCallback, useSyncExternalStore } from "react";
import { z } from "zod";
import { parseState as parseAdmin } from "../../gen/app__admin.ts";
import { parseState as parseCrm } from "../../gen/app__admin__crm.ts";
import { parseState as parseReferrals } from "../../gen/app__admin__referrals.ts";
import { parseState as parseDeposits } from "../../gen/app__billing__deposits.ts";
import { parseState as parseLedger } from "../../gen/app__billing__ledger.ts";
import { parseState as parseConsole } from "../../gen/app__console.ts";
import { parseState as parseBatch } from "../../gen/app__console__batch.ts";
import { parseState as parseChat } from "../../gen/app__console__chat.ts";
import { parseState as parseLogs } from "../../gen/app__console__logs.ts";
import { parseState as parseKeys } from "../../gen/app__keys.ts";
import { initial as initialSite, parseState as parseSite } from "../../gen/app__site.ts";
import { parseState as parseTeams } from "../../gen/app__teams.ts";
import { parseState as parseUsage } from "../../gen/app__usage.ts";
import { parseSupportState } from "../support-model.ts";
import { browserJson, subscribeEvents } from "./browser-transport.vibe";
import { apiErrorMessageSchema } from "./api-error.ts";
import { scheduleAfter } from "./schedule.vibe";

export interface Remote<T> {
  state: T | undefined;
  receivedAt?: number | undefined;
  send: (input: unknown, expectedWallet?: string) => Promise<boolean>;
  error: string | undefined;
}

const workspaceKeysSchema = z.strictObject({ keys: z.array(z.unknown()) });
const teamDirectorySchema = z.strictObject({ teams: z.array(z.unknown()) });

function parseWorkspaceKeys(input: unknown) {
  const wire = workspaceKeysSchema.safeParse(input);
  if (!wire.success) return undefined;
  const parsed = parseKeys({ keys: wire.data.keys, refundRefs: [] });
  return parsed && { keys: parsed.keys };
}

function parseTeamDirectory(input: unknown) {
  const wire = teamDirectorySchema.safeParse(input);
  if (!wire.success) return undefined;
  const parsed = parseTeams({ teams: wire.data.teams, releaseRefs: [] });
  return parsed && { teams: parsed.teams };
}

const stateParsers = {
  admin: (input: unknown) => input === null ? null : parseAdmin(input),
  "admin-crm": parseCrm,
  "admin-referrals": parseReferrals,
  "billing-deposits": parseDeposits,
  "billing-ledger": parseLedger,
  console: parseConsole,
  console__batch: parseBatch,
  console__chat: parseChat,
  console__logs: parseLogs,
  site: (input: unknown) => parseSite({ ...initialSite, status: input })?.status,
  "site-incidents": (input: unknown) => parseSite({ ...initialSite, history: input })?.history,
  support: parseSupportState,
  teams: parseTeamDirectory,
  usage: parseUsage,
  "workspace-keys": parseWorkspaceKeys,
};

type MachineName = keyof typeof stateParsers;
type MachineState = { [Name in MachineName]: Exclude<ReturnType<typeof stateParsers[Name]>, undefined> };
const decode: { [Name in MachineName]: (input: unknown) => MachineState[Name] | undefined } = stateParsers;

type MachineSnapshots = {
  [Name in MachineName]?: {
    state: MachineState[Name] | undefined;
    receivedAt: number | undefined;
    error: string | undefined;
  };
};
type MachineSnapshot<Name extends MachineName> = NonNullable<MachineSnapshots[Name]>;

const base = (name: MachineName) => `/api/machines/${name}`;
const emptySnapshot = { state: undefined, receivedAt: undefined, error: undefined };

const frameSchema = z.object({
  machine: z.string(),
  state: z.unknown(),
});

const postAnswerSchema = z.looseObject({
  ok: z.boolean().optional(),
  error: apiErrorMessageSchema.optional(),
  state: z.unknown().optional(),
});

const writeAnswerStateVisible = new Set<MachineName>(["console", "console__chat", "console__logs", "console__batch", "workspace-keys"]);

type MachineFrame = z.infer<typeof frameSchema>;

let machineSnapshots: MachineSnapshots = {};
const machineListeners = new Map<MachineName, Set<() => void>>();
const multiplexed = Symbol("multiplexed");
type StreamKey = MachineName | typeof multiplexed;
type Connection =
  | { kind: "streaming"; close: () => void }
  | { kind: "backoff"; cancel: () => void };
const connections = new Map<StreamKey, Connection>();
const scopedMachines = new Set<MachineName>(["workspace-keys", "usage"]);
let streamError: string | undefined;

function parseFrame(raw: string): MachineFrame | undefined {
  try {
    const parsed = frameSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : undefined;
  } catch {
    return undefined;
  }
}

function machineSnapshot<Name extends MachineName>(name: Name): MachineSnapshot<Name> {
  return machineSnapshots[name] ?? emptySnapshot;
}

function updateMachine<Name extends MachineName>(name: Name, update: Partial<Pick<MachineSnapshot<Name>, "state" | "error">>) {
  const current = machineSnapshot(name);
  const next: MachineSnapshot<Name> = { ...current, ...update };
  if (next.state === current.state && next.error === current.error) return;
  if (next.state !== current.state) next.receivedAt = next.state === undefined ? undefined : Date.now();
  machineSnapshots[name] = next;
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

function isMachineName(name: string): name is MachineName {
  return Object.hasOwn(stateParsers, name);
}

function publish<Name extends MachineName>(name: Name, input: unknown) {
  const state = decode[name](input);
  if (state !== undefined) updateMachine(name, { state });
}

function connectionKey(name: MachineName): StreamKey {
  return scopedMachines.has(name) ? name : multiplexed;
}

function hasListeners(key: StreamKey): boolean {
  return key === multiplexed
    ? [...machineListeners.keys()].some((name) => connectionKey(name) === key)
    : machineListeners.has(key);
}

function openConnection(key: StreamKey, previousDelay = 0) {
  if (walletSuspended || connections.has(key)) return;
  const current = () => connections.get(key) === live;
  const setError = (error: string | undefined) => {
    if (key === multiplexed) setStreamError(error);
    else updateMachine(key, { error });
  };
  const close = subscribeEvents(key === multiplexed ? "/api/machines/stream" : `${base(key)}/stream`, {
    open: () => {
      if (!current()) return;
      previousDelay = 0;
      setError(undefined);
    },
    message: (message) => {
      if (!current()) return;
      if (key === multiplexed) {
        const frame = parseFrame(message);
        if (frame && isMachineName(frame.machine)) publish(frame.machine, frame.state);
        return;
      }
      try {
        publish(key, JSON.parse(message));
      } catch {
        return;
      }
    },
    error: (closed) => {
      if (!current()) return;
      if (closed) {
        const delay = Math.min(Math.max(previousDelay * 2, 1000), 30_000);
        live.close();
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
    },
  });
  const live = { kind: "streaming", close } satisfies Connection;
  connections.set(key, live);
}

function closeConnection(key: StreamKey) {
  const connection = connections.get(key);
  connections.delete(key);
  if (connection?.kind === "streaming") connection.close();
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
    machineSnapshots = {};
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
  machineSnapshots = {};
  for (const listeners of machineListeners.values()) {
    for (const notify of listeners) notify();
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", closeStreams);
  window.addEventListener("pageshow", openStreams);
}

function subscribeMachine(name: MachineName, notify: () => void) {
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

export function reconnectMachine(name: MachineName) {
  updateMachine(name, { error: undefined });
  const key = connectionKey(name);
  closeConnection(key);
  if (hasListeners(key)) openConnection(key);
}

export async function readRemoteState<Name extends MachineName>(name: Name, wallet: string): Promise<MachineState[Name] | undefined> {
  const generation = walletGeneration;
  if (walletSuspended || boundWallet !== wallet) return undefined;
  const response = await browserJson(base(name));
  if (!response.ok) return undefined;
  return generation === walletGeneration ? decode[name](response.value) : undefined;
}

export function useRemote<Name extends MachineName>(name: Name, chatDigest?: string): Remote<MachineState[Name]> {
  const subscribe = useCallback((notify: () => void) => subscribeMachine(name, notify), [name]);
  const snapshot = useSyncExternalStore(subscribe, () => machineSnapshot(name), () => emptySnapshot);

  const send = useCallback(
    async (input: unknown, expectedWallet?: string) => {
      if (walletSuspended || (expectedWallet !== undefined && expectedWallet !== boundWallet)) return false;
      const generation = walletGeneration;
      try {
        const response = await browserJson(base(name), {
          method: "POST",
          headers: chatDigest ? { "x-sonnely-chat-session": chatDigest } : {},
          value: input,
        });
        const parsed = postAnswerSchema.safeParse(response.value);
        if (generation !== walletGeneration) return false;
        const answer = parsed.success ? parsed.data : undefined;
        if (!answer?.ok) {
          updateMachine(name, { error: answer?.error ?? `request failed (HTTP ${response.status})` });
          return false;
        }
        const state = writeAnswerStateVisible.has(name) ? decode[name](answer.state) : undefined;
        updateMachine(name, state === undefined ? { error: undefined } : { state, error: undefined });
        return true;
      } catch (cause) {
        if (generation !== walletGeneration) return false;
        updateMachine(name, { error: cause instanceof Error ? cause.message : "request failed" });
        return false;
      }
    },
    [name, chatDigest],
  );

  return { state: snapshot.state, receivedAt: snapshot.receivedAt, send, error: snapshot.error };
}
