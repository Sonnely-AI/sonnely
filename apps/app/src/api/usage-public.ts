import type { Entry } from "../../gen/app__billing__ledger.ts";
import type { Key } from "../../gen/app__keys.ts";
import { keyVisibleRows, settlementEntries, settlementTotals, settlementWindowTotals, totals as usageTotals, type Row, type Status } from "../../gen/app__usage.ts";

const statusByName: Record<string, Status> = { complete: "Complete", failed: "Failed", pending: "Pending", unreported: "Unreported" };
const statuses = new Set(Object.keys(statusByName));
const cursorStatuses = new Set<Status>(["Complete", "Failed", "Pending", "Unreported"]);
const maxLimit = 500;

export type UsageQuery = {
  startMs: number;
  endMs: number;
  limit: number;
  cursor: UsageCursor | undefined;
  keyId: string;
  project: string;
  status: Status | undefined;
};

export type UsageCursor = { time: number; id: string; startMs: number; endMs: number; keyId: string; project: string; status: Status | undefined };

export type QueryResult = { ok: true; query: UsageQuery } | { ok: false; message: string };

function integerParam(params: URLSearchParams, name: string) {
  const raw = params.get(name);
  if (raw === null || raw.trim() === "") return undefined;
  if (!/^\d+$/.test(raw)) return null;
  const value = Number(raw);
  return Number.isSafeInteger(value) ? value : null;
}

function textParam(params: URLSearchParams, name: string) {
  return params.get(name)?.trim() ?? "";
}

function decodeCursor(raw: string): UsageCursor | undefined {
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as Partial<UsageCursor>;
    if (typeof parsed.time !== "number" || !Number.isSafeInteger(parsed.time) || typeof parsed.id !== "string") return undefined;
    if (typeof parsed.startMs !== "number" || !Number.isSafeInteger(parsed.startMs) || typeof parsed.endMs !== "number" || !Number.isSafeInteger(parsed.endMs)) return undefined;
    if (typeof parsed.keyId !== "string" || typeof parsed.project !== "string") return undefined;
    if (parsed.status !== undefined && !cursorStatuses.has(parsed.status)) return undefined;
    return { time: parsed.time, id: parsed.id, startMs: parsed.startMs, endMs: parsed.endMs, keyId: parsed.keyId, project: parsed.project, status: parsed.status };
  } catch {
    return undefined;
  }
}

export function encodeCursor(cursor: UsageCursor) {
  return Buffer.from(JSON.stringify(cursor), "utf8").toString("base64url");
}

export function parseUsageQuery(params: URLSearchParams, now: number, exportRows = false): QueryResult {
  const endValue = integerParam(params, "end_ms");
  const startValue = integerParam(params, "start_ms");
  const limitValue = integerParam(params, "limit");
  if (endValue === null || startValue === null || limitValue === null) return { ok: false, message: "Window and limit values must be nonnegative integers." };
  const rawCursor = textParam(params, "cursor");
  const cursor = rawCursor === "" || exportRows ? undefined : decodeCursor(rawCursor);
  if (rawCursor !== "" && cursor === undefined && !exportRows) return { ok: false, message: "cursor is invalid." };
  const rawStatus = textParam(params, "status").toLowerCase();
  if (rawStatus !== "" && !statuses.has(rawStatus)) return { ok: false, message: "status must be complete, failed, pending, or unreported." };
  const keyParam = textParam(params, "key_id");
  const projectParam = textParam(params, "project");
  const statusParam = rawStatus === "" ? undefined : statusByName[rawStatus];
  if (cursor !== undefined) {
    const conflictingWindow = (startValue !== undefined && startValue !== cursor.startMs) || (endValue !== undefined && endValue !== cursor.endMs);
    const conflictingFilters = (params.has("key_id") && keyParam !== cursor.keyId) || (params.has("project") && projectParam !== cursor.project) || (params.has("status") && statusParam !== cursor.status);
    if (conflictingWindow || conflictingFilters) return { ok: false, message: "cursor does not match the requested window or filters." };
  }
  const endMs = cursor?.endMs ?? endValue ?? now;
  const startMs = cursor?.startMs ?? startValue ?? Math.max(0, endMs - 30 * 86_400_000);
  const limit = limitValue ?? 100;
  if (startMs >= endMs) return { ok: false, message: "start_ms must be before end_ms." };
  if (!exportRows && (limit < 1 || limit > maxLimit)) return { ok: false, message: "limit must be between 1 and 500." };
  return {
    ok: true,
    query: {
      startMs,
      endMs,
      limit: exportRows ? 0 : limit,
      cursor,
      keyId: cursor?.keyId ?? keyParam,
      project: cursor?.project ?? projectParam,
      status: cursor?.status ?? statusParam,
    },
  };
}

function compareRows(a: Row, b: Row) {
  return a.time - b.time || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

function filteredRows(rows: readonly Row[], query: UsageQuery) {
  return rows
    .filter((row) => row.time >= query.startMs && row.time < query.endMs)
    .filter((row) => query.keyId === "" || row.keyId === query.keyId)
    .filter((row) => query.project === "" || row.project === query.project)
    .filter((row) => query.status === undefined || row.status === query.status)
    .sort(compareRows);
}

type Settlement = ReturnType<typeof settlementTotals>;
type JoinedUsage = { row: Row; facts: ReturnType<typeof settlementEntries>; money: Settlement };

function ledgerIdentity(wallet: string, reference: string) {
  return JSON.stringify([wallet, reference]);
}

function reconcileRows(rows: readonly Row[], ledger: readonly Entry[]): JoinedUsage[] {
  const byReference = new Map<string, Entry[]>(rows.map((row) => [ledgerIdentity(row.wallet, row.id), []]));
  for (const entry of ledger) byReference.get(ledgerIdentity(entry.wallet, entry.detail))?.push(entry);
  return rows.map((row) => {
    const entries = byReference.get(ledgerIdentity(row.wallet, row.id)) ?? [];
    const facts = settlementEntries(row, entries);
    return { row, facts, money: settlementTotals(row, facts) };
  });
}

function totals(rows: JoinedUsage[]) {
  const usage = usageTotals(rows.map(({ row }) => row));
  const money = settlementWindowTotals(rows.map(({ money }) => money));
  return {
    requests: usage.requests,
    input_tokens: usage.input,
    cached_input_tokens: usage.cached,
    output_tokens: usage.output,
    spend_microusd: money.netCharged,
    held_microusd: money.held,
  };
}

function serializedRow({ row, facts, money }: JoinedUsage) {
  return {
    id: row.id,
    object: "usage_row",
    time_ms: row.time,
    created_at: new Date(row.time).toISOString(),
    status: row.status.toLowerCase(),
    model: row.model,
    provider: row.provider === "NearAI" ? "near-ai" : row.provider.toLowerCase(),
    key_id: row.keyId === "" ? null : row.keyId,
    key_name: row.keyName,
    project_id: row.project === "" ? null : row.project,
    input_tokens: row.input,
    cached_input_tokens: row.cached < 0 ? null : row.cached,
    output_tokens: row.output,
    cost_microusd: row.cost,
    provider_duration_ms: row.providerMs < 0 ? null : row.providerMs,
    settlement: {
      reserved_microusd: money.reserved,
      released_microusd: money.released,
      charged_microusd: money.charged,
      refunded_microusd: money.refunded,
      net_charged_microusd: money.netCharged,
      held_microusd: money.held,
      entries: facts.map((fact) => ({ kind: fact.kind.toLowerCase(), amount_microusd: fact.amount })),
    },
  };
}

function afterCursor(row: Row, cursor: { time: number; id: string } | undefined) {
  return cursor === undefined || row.time > cursor.time || (row.time === cursor.time && row.id > cursor.id);
}

export function usagePage(rows: readonly Row[], ledgerEntries: readonly Entry[], key: Key, memberProjects: readonly string[], query: UsageQuery) {
  const matching = reconcileRows(filteredRows(keyVisibleRows([...rows], key.wallet, key.project, [...memberProjects]), query), ledgerEntries);
  const pageRows = matching.filter(({ row }) => afterCursor(row, query.cursor)).slice(0, query.limit);
  const last = pageRows.at(-1)?.row;
  const nextCursor = last !== undefined && matching.some(({ row }) => afterCursor(row, { time: last.time, id: last.id })) ? encodeCursor({ time: last.time, id: last.id, startMs: query.startMs, endMs: query.endMs, keyId: query.keyId, project: query.project, status: query.status }) : null;
  return {
    object: "list",
    data: pageRows.map(serializedRow),
    has_more: nextCursor !== null,
    next_cursor: nextCursor,
    window: { start_ms: query.startMs, end_ms: query.endMs, inclusive_end: false },
    totals: totals(matching),
  };
}

export function usageExport(rows: readonly Row[], ledgerEntries: readonly Entry[], key: Key, memberProjects: readonly string[], query: UsageQuery) {
  const matching = reconcileRows(filteredRows(keyVisibleRows([...rows], key.wallet, key.project, [...memberProjects]), query), ledgerEntries);
  return {
    object: "usage_export",
    data: matching.map(serializedRow),
    window: { start_ms: query.startMs, end_ms: query.endMs, inclusive_end: false },
    totals: totals(matching),
  };
}
