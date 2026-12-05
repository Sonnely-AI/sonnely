import type { Entry } from "../../gen/app__billing__ledger.ts";
import type { Key } from "../../gen/app__keys.ts";
import type { Row, Status } from "../../gen/app__usage.ts";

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
  const startMs = cursor?.startMs ?? startValue ?? endMs - 30 * 86_400_000;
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

export function visibleRowsForKey(rows: readonly Row[], key: Key, memberProjects: readonly string[]) {
  if (key.project !== "") return rows.filter((row) => row.project === key.project);
  const projects = new Set(memberProjects);
  return rows.filter((row) => row.wallet === key.wallet || (row.project !== "" && projects.has(row.project)));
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

function totals(rows: readonly Row[]) {
  return rows.reduce((sum, row) => ({
    requests: sum.requests + 1,
    input_tokens: sum.input_tokens + row.input,
    cached_input_tokens: sum.cached_input_tokens + Math.max(row.cached, 0),
    output_tokens: sum.output_tokens + row.output,
    spend_microusd: sum.spend_microusd + (row.status === "Complete" ? row.cost : 0),
    held_microusd: sum.held_microusd + (row.status === "Pending" || row.status === "Unreported" ? row.cost : 0),
  }), { requests: 0, input_tokens: 0, cached_input_tokens: 0, output_tokens: 0, spend_microusd: 0, held_microusd: 0 });
}

type LedgerFact = { kind: string; amount_microusd: number };
type SettlementLookup = (row: Row) => LedgerFact[];

function settlementLookup(ledgerEntries: readonly Entry[]): SettlementLookup {
  const facts = new Map<string, LedgerFact[]>();
  for (const entry of ledgerEntries) {
    if (entry.kind !== "Reserve" && entry.kind !== "Release" && entry.kind !== "Charge" && entry.kind !== "Refund") continue;
    const ref = JSON.stringify([entry.wallet, entry.detail]);
    facts.set(ref, [...(facts.get(ref) ?? []), { kind: entry.kind.toLowerCase(), amount_microusd: entry.amount }]);
  }
  return (row) => facts.get(JSON.stringify([row.wallet, row.id])) ?? [];
}

function settlement(row: Row, lookup: SettlementLookup) {
  const entries = lookup(row);
  const amount = (kind: string) => entries.filter((entry) => entry.kind === kind).reduce((sum, entry) => sum + entry.amount_microusd, 0);
  const reserved = amount("reserve");
  const released = amount("release");
  const charged = amount("charge");
  const refunded = amount("refund");
  return {
    reserved_microusd: reserved,
    released_microusd: released,
    charged_microusd: charged,
    refunded_microusd: refunded,
    net_charged_microusd: charged - refunded,
    held_microusd: reserved - released,
    entries,
  };
}

function serializedRow(row: Row, lookup: SettlementLookup) {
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
    settlement: settlement(row, lookup),
  };
}

function afterCursor(row: Row, cursor: { time: number; id: string } | undefined) {
  return cursor === undefined || row.time > cursor.time || (row.time === cursor.time && row.id > cursor.id);
}

export function usagePage(rows: readonly Row[], ledgerEntries: readonly Entry[], key: Key, memberProjects: readonly string[], query: UsageQuery) {
  const matching = filteredRows(visibleRowsForKey(rows, key, memberProjects), query);
  const lookup = settlementLookup(ledgerEntries);
  const pageRows = matching.filter((row) => afterCursor(row, query.cursor)).slice(0, query.limit);
  const last = pageRows.at(-1);
  const nextCursor = last !== undefined && matching.some((row) => afterCursor(row, { time: last.time, id: last.id })) ? encodeCursor({ time: last.time, id: last.id, startMs: query.startMs, endMs: query.endMs, keyId: query.keyId, project: query.project, status: query.status }) : null;
  return {
    object: "list",
    data: pageRows.map((row) => serializedRow(row, lookup)),
    has_more: nextCursor !== null,
    next_cursor: nextCursor,
    window: { start_ms: query.startMs, end_ms: query.endMs, inclusive_end: false },
    totals: totals(matching),
  };
}

export function usageExport(rows: readonly Row[], ledgerEntries: readonly Entry[], key: Key, memberProjects: readonly string[], query: UsageQuery) {
  const matching = filteredRows(visibleRowsForKey(rows, key, memberProjects), query);
  const lookup = settlementLookup(ledgerEntries);
  return {
    object: "usage_export",
    data: matching.map((row) => serializedRow(row, lookup)),
    window: { start_ms: query.startMs, end_ms: query.endMs, inclusive_end: false },
    totals: totals(matching),
  };
}
