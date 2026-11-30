// spec/app/console/logs.md, "Story: Review request activity"
import { Activity, ArrowUpRight, Download, List, RefreshCw, Search } from "lucide-react";
import { useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { Alert, Button, Card, Dialog, DialogContent, DialogTitle, Input, Label, cn } from "@repo/ui";
import type { LogEntry, Logs, LogStatus, Window } from "../../../../gen/app__console__logs.ts";
import { catalog } from "../../../../gen/app__console__catalog.ts";
import { visible } from "../../../../gen/app__console__logs.ts";
import { useRemote, type Remote } from "../../remote.ts";
import { SearchField } from "../../search.tsx";
import { useWorkspaceSession } from "./frame.tsx";
import {
  CopyButton,
  FilterPanel,
  WorkspaceHeading,
  amount,
  creditBalance,
  creditDecimal,
  milliseconds,
} from "./bits.tsx";
import { providerIds, providerNames } from "./logs-shared.tsx";
import "./logs.css";

const defaults = { days: "7", provider: "", model: "", keyName: "", status: "" };
const statusLabels: Record<LogStatus, string> = {
  Pending: "In progress",
  Complete: "Completed",
  Failed: "Failed",
  Unreported: "Under review",
};
const lowerStatus: Record<string, LogStatus> = {
  pending: "Pending",
  complete: "Complete",
  failed: "Failed",
  unreported: "Unreported",
};
const machineStatus: Record<LogStatus, string> = {
  Pending: "pending",
  Complete: "complete",
  Failed: "failed",
  Unreported: "unreported",
};
const statusTones: Record<LogStatus, string> = {
  Pending: "border-info/40 bg-info/10 text-info",
  Complete: "border-ok/40 bg-ok/10 text-ok",
  Failed: "border-destructive/40 bg-destructive/10 text-destructive",
  Unreported: "border-warn/50 bg-warn/10 text-warn",
};
const formatTime = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  second: "2-digit",
  timeZone: "UTC",
});
const time = (value: number) => formatTime.format(value) + " UTC";
const modelNames = new Map(
  catalog.flatMap((entry) =>
    entry.routes.filter((route) => route.endpoint === "chat/completions").map((route) => [route.modelId, entry.name]),
  ),
);
const windows: Record<string, Window> = { "7": "Week", "30": "Month", "90": "Quarter", all: "AllTime" };
const windowDays: Record<Window, string> = { Week: "7", Month: "30", Quarter: "90", AllTime: "all" };
const logPath = "/console/logs";
const pageSize = 50;

const sampleHistoryIds = new Set(["req-4f8c2a1b9d0e6f5a2b3c", "req-77aa10bc9d2f4e6a8c0d", "req-1b2c3d4e5f6a7b8c9d0e"]);

type LogRow = LogEntry & {
  providerRejections?: { provider: string; model: string; startedAt: number; endedAt: number; httpStatus: 429 }[];
  providerRequest?: string;
  providerStatus?: number;
  outcome?: string;
  settledAt?: number;
  providerDurationMs?: number;
  timeToFirstTokenMs?: number;
  cachedTokens?: number;
  reasoningTokens?: number;
  stream?: boolean;
};

const captionClass = "text-sm text-muted-foreground";
const linkClass = "inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline";
const controlLabelClass = "grid min-w-0 gap-1 text-sm text-muted-foreground";
const selectClass = "h-9 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm text-foreground";
const tableWrapClass = "overflow-x-auto rounded-md border border-border";
const tableClass = "w-full border-collapse text-left text-sm";
const tableHeadClass = "border-b border-border px-3 py-2 font-mono text-xs font-medium uppercase tracking-wide text-muted-foreground";
const tableCellClass = "border-b border-border px-3 py-3 align-top whitespace-nowrap";

const locationEvent = "sonnely:locationchange";

function interceptLogsPopstate(event: Event) {
  if (window.location.pathname !== logPath) return;
  event.stopImmediatePropagation();
  window.dispatchEvent(new Event(locationEvent));
}

if (typeof window !== "undefined") window.addEventListener("popstate", interceptLogsPopstate);

function subscribeLocation(callback: () => void) {
  window.addEventListener("popstate", callback);
  window.addEventListener(locationEvent, callback);
  return () => {
    window.removeEventListener("popstate", callback);
    window.removeEventListener(locationEvent, callback);
  };
}

function locationSearch() {
  return window.location.search;
}

function navigateLogs(path: string, replace = false) {
  if (replace) window.history.replaceState(null, "", path);
  else window.history.pushState(null, "", path);
  window.dispatchEvent(new Event(locationEvent));
}

function detailPath(id: string) {
  return logPath + "?" + new URLSearchParams({ request: id }).toString();
}

function rowTime(row: LogRow) {
  return row.time > 0 ? row.time : Date.now() - row.ageDays * 86_400_000;
}

function billing(row: LogRow) {
  if (row.status === "Failed") return "Released";
  return (row.status === "Complete" ? "Charged " : "Reserved ") + creditBalance(row.cost);
}

function csvCell(value: string | number) {
  let text = String(value);
  if (typeof value === "string" && /^[\s\uFEFF]*[=+\-@\t\r\n]/.test(text)) text = "'" + text;
  return /[",\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
}

function requestLogCsv(rows: readonly LogRow[]) {
  const header = [
    "request_id",
    "time_utc",
    "model",
    "provider",
    "endpoint",
    "key_name",
    "status",
    "input_tokens",
    "output_tokens",
    "cached_tokens",
    "reasoning_tokens",
    "duration_ms",
    "charged_usd",
    "reserved_usd",
    "provider_status",
  ];
  return (
    [
      header.join(","),
      ...rows.map((row) =>
        [
          row.id,
          new Date(rowTime(row)).toISOString(),
          row.model,
          row.provider,
          row.endpoint ?? "",
          row.keyName,
          machineStatus[row.status],
          row.input,
          row.output,
          row.cachedTokens ?? "",
          row.reasoningTokens ?? "",
          row.durationMs ?? "",
          row.status === "Complete" ? creditDecimal(row.cost) : "",
          row.status === "Pending" || row.status === "Unreported" ? creditDecimal(row.cost) : "",
          row.providerStatus ?? "",
        ]
          .map(csvCell)
          .join(","),
      ),
    ].join("\r\n") + "\r\n"
  );
}

function DetailList({ fields }: { fields: [string, string | number | undefined][] }) {
  return (
    <dl className="grid">
      {fields.map(([name, value]) =>
        value === undefined ? null : (
          <div key={name} className="grid gap-1 border-b border-border py-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] sm:gap-3">
            <dt className="text-sm text-muted-foreground">{name}</dt>
            <dd className="min-w-0 break-words text-sm">{value}</dd>
          </div>
        ),
      )}
    </dl>
  );
}

function RequestDetail({ id, row, loaded, close, restoreFocus }: {
  id: string;
  row: LogRow | undefined;
  loaded: boolean;
  close: () => void;
  restoreFocus: (event: Event) => void;
}) {
  return (
    <Dialog open onOpenChange={(open) => {
      if (!open) close();
    }}>
      <DialogContent data-log-part="drawer" closeLabel="Close request details" onCloseAutoFocus={restoreFocus} className="gap-0 overflow-y-auto p-0">
        <div className="sticky top-0 border-b border-border bg-popover px-5 py-4 pr-14">
          <DialogTitle className="text-lg font-semibold">Request details</DialogTitle>
          {row && (
            <p className={captionClass}>
              {statusLabels[row.status]} · {time(rowTime(row))}
            </p>
          )}
        </div>
        <div className="grid gap-4 px-5 py-5">
          {!row && loaded ? (
            <p role="status" className={captionClass}>
              Request {id} is not in this workspace’s history. Check the reference, or sign in with the wallet that ran it.
            </p>
          ) : !row ? (
            <p role="status" className={captionClass}>
              Loading request details…
            </p>
          ) : (
            <>
              {sampleHistoryIds.has(row.id) && (
                <Alert variant="info">
                  Sample row: part of the seeded example history every workspace opens with, not a real request you ran.
                </Alert>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <CopyButton value={row.id} label="Copy request reference" />
                <CopyButton value={location.origin + detailPath(row.id)} label="Copy link to request" />
              </div>
              <section aria-labelledby="request-route-heading">
                <h3 id="request-route-heading" className="mb-2 text-sm font-semibold">Route and status</h3>
                {!!row.providerRejections?.length && (
                  <ol className="mb-3 grid gap-1 pl-5 text-sm text-muted-foreground" aria-label="Provider attempts">
                    {row.providerRejections.map((attempt) => (
                      <li key={attempt.provider}>
                        {providerNames[attempt.provider] ?? attempt.provider} · Rate limited (HTTP 429) ·{" "}
                        {milliseconds(attempt.endedAt - attempt.startedAt)}
                      </li>
                    ))}
                    <li>
                      {providerNames[row.provider] ?? row.provider} · {statusLabels[row.status]}
                    </li>
                  </ol>
                )}
                <DetailList
                  fields={[
                    ["Request reference", row.id],
                    ["Model ID", row.model],
                    ["Provider", providerNames[row.provider] ?? row.provider],
                    ["Endpoint", row.endpoint ? "/" + row.endpoint : undefined],
                    ["Key", row.keyName],
                    ["Provider status", row.providerStatus],
                    ["Provider request", row.providerRequest],
                    ["Outcome", row.outcome],
                    ["Streaming", row.stream === undefined ? undefined : row.stream ? "Yes" : "No"],
                  ]}
                />
              </section>
              <section aria-labelledby="request-usage-heading">
                <h3 id="request-usage-heading" className="mb-2 text-sm font-semibold">Usage and billing</h3>
                <DetailList
                  fields={[
                    ["Billing", billing(row)],
                    ["Input tokens", amount(row.input)],
                    ["Output tokens", amount(row.output)],
                    ["Cached input tokens", amount(row.cachedTokens)],
                    ["Reasoning output tokens", amount(row.reasoningTokens)],
                  ]}
                />
              </section>
              <section aria-labelledby="request-timing-heading">
                <h3 id="request-timing-heading" className="mb-2 text-sm font-semibold">Timing</h3>
                <DetailList
                  fields={[
                    ["Started", time(rowTime(row))],
                    ["Settled", row.settledAt === undefined ? undefined : time(row.settledAt)],
                    ["Total duration", milliseconds(row.durationMs)],
                    ["Provider duration", milliseconds(row.providerDurationMs)],
                    ["Time to first token", milliseconds(row.timeToFirstTokenMs)],
                  ]}
                />
              </section>
              <div className="grid gap-2">
                {(row.endpoint === "chat/completions" || !row.endpoint) && (
                  <a className={linkClass} href="/verify">
                    Inspect a completion receipt <ArrowUpRight size={15} aria-hidden="true" />
                  </a>
                )}
                <a className={linkClass} href="/console/support">
                  Get help with a request <ArrowUpRight size={15} aria-hidden="true" />
                </a>
              </div>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function LogResults({ rows, error, open }: { rows: LogRow[]; error: string | undefined; open: (id: string, trigger: HTMLElement) => void }) {
  const [limit, setLimit] = useState(pageSize);
  const shown = rows.slice(0, limit);
  const nextCursor = rows.length > limit;

  function exportRows() {
    if (!rows.length) return;
    const blob = new Blob([requestLogCsv(rows)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "sonnely-request-logs-" + new Date().toISOString().slice(0, 10) + ".csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Card asChild>
      <section aria-labelledby="request-log-table-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="request-log-table-heading" className="text-base font-semibold">Request history</h2>
          <Button variant="outline" size="sm" disabled={!rows.length} onClick={exportRows}>
            <Download size={16} aria-hidden="true" /> Export loaded CSV
          </Button>
        </div>
        <p role="status" className={captionClass}>
          {!rows.length
            ? error
              ? "Request history unavailable."
              : "No matching requests."
            : `${rows.length} ${rows.length === 1 ? "request" : "requests"} loaded`}
        </p>
        {error && <Alert variant="destructive">{error}</Alert>}
        {!!shown.length && (
          <div data-log-part="card-table" className={tableWrapClass} role="region" aria-labelledby="request-log-table-heading" tabIndex={0}>
            <table className={tableClass} aria-label="Request logs">
              <thead>
                <tr>
                  <th scope="col" className={tableHeadClass}>Request</th>
                  <th scope="col" className={tableHeadClass}>Provider</th>
                  <th scope="col" className={tableHeadClass}>Status</th>
                  <th scope="col" className={tableHeadClass}>Duration</th>
                  <th scope="col" className={tableHeadClass}>Tokens</th>
                  <th scope="col" className={tableHeadClass}>Billing</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((row) => (
                  <tr key={row.id}>
                    <th scope="row" className={cn(tableCellClass, "font-medium whitespace-normal")}>
                      <div className="grid min-w-52 gap-1 font-normal">
                        <a
                          className={linkClass}
                          href={detailPath(row.id)}
                          aria-label={`View ${modelNames.get(row.model) ?? row.model} request ${row.id}`}
                          onClick={(event) => {
                            event.preventDefault();
                            open(row.id, event.currentTarget);
                          }}
                        >
                          {modelNames.get(row.model) ?? row.model}
                        </a>
                        <span className={captionClass}>{time(rowTime(row))}</span>
                        {row.endpoint && <code className={cn(captionClass, "font-mono")}>/{row.endpoint}</code>}
                        {sampleHistoryIds.has(row.id) && <span className={captionClass}>Sample</span>}
                      </div>
                    </th>
                    <td data-label="Provider" className={tableCellClass}>{providerNames[row.provider] ?? row.provider}</td>
                    <td data-label="Status" className={tableCellClass}>
                      <span className={cn("inline-flex w-max items-center whitespace-nowrap rounded-full border px-2.5 py-1 font-mono text-xs", statusTones[row.status])}>
                        {statusLabels[row.status]}
                      </span>
                    </td>
                    <td data-label="Duration" className={tableCellClass}>{milliseconds(row.durationMs) ?? "—"}</td>
                    <td data-label="Tokens" className={tableCellClass}>{amount(row.input + row.output)}</td>
                    <td data-label="Billing" data-span className={tableCellClass}>{billing(row)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {nextCursor && (
          <div className="flex pt-2">
            <Button variant="outline" onClick={() => setLimit((value) => value + pageSize)}>
              Load older requests
            </Button>
          </div>
        )}
      </section>
    </Card>
  );
}

function machineDraft(state: Logs): typeof defaults {
  return {
    days: windowDays[state.window],
    provider: state.provider,
    model: state.model,
    keyName: state.keyName,
    status: state.showing.tag === "One" ? machineStatus[state.showing.status] : "",
  };
}

function filtersAreDefault(state: Logs | undefined) {
  return !state || (state.window === "Week" && !state.provider && !state.model && !state.keyName && state.showing.tag === "AnyStatus");
}

function FiltersForm({ initial, logs }: { initial: typeof defaults; logs: Remote<Logs> }) {
  const [draft, setDraft] = useState(initial);

  async function sendFilters(applied: typeof defaults) {
    await logs.send({ type: "setWindow", window: windows[applied.days] ?? "Week" });
    await logs.send({ type: "setProvider", provider: applied.provider });
    await logs.send({
      type: "setShowing",
      showing: applied.status ? { tag: "One", status: lowerStatus[applied.status] } : { tag: "AnyStatus" },
    });
    await logs.send({ type: "setModel", model: applied.model.trim() });
    await logs.send({ type: "setKeyName", keyName: applied.keyName.trim() });
  }

  async function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const applied = { ...draft, model: draft.model.trim(), keyName: draft.keyName.trim() };
    setDraft(applied);
    await sendFilters(applied);
  }

  return (
    <form className="grid gap-3" onSubmit={(event) => void applyFilters(event)}>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Label className={controlLabelClass}>
          Date range
          <select className={selectClass} value={draft.days} onChange={(event) => setDraft({ ...draft, days: event.target.value })}>
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
            <option value="all">All time</option>
          </select>
        </Label>
        <Label className={controlLabelClass}>
          Provider
          <select className={selectClass} value={draft.provider} onChange={(event) => setDraft({ ...draft, provider: event.target.value })}>
            <option value="">All providers</option>
            {providerIds.map((id) => (
              <option key={id} value={id}>
                {providerNames[id]}
              </option>
            ))}
          </select>
        </Label>
        <Label className={controlLabelClass}>
          Status
          <select className={selectClass} value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value })}>
            <option value="">All statuses</option>
            {Object.keys(lowerStatus).map((id) => (
              <option key={id} value={id}>
                {statusLabels[lowerStatus[id]]}
              </option>
            ))}
          </select>
        </Label>
        <Label className={controlLabelClass}>
          Model ID
          <Input
            value={draft.model}
            maxLength={100}
            placeholder="Any model"
            onChange={(event) => setDraft({ ...draft, model: event.target.value })}
          />
        </Label>
        <Label className={controlLabelClass}>
          Key name
          <Input
            value={draft.keyName}
            maxLength={60}
            placeholder="Any key"
            onChange={(event) => setDraft({ ...draft, keyName: event.target.value })}
          />
        </Label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit">Apply filters</Button>
        <Button variant="outline" disabled={filtersAreDefault(logs.state)} onClick={() => void logs.send({ type: "resetFilters" })}>
          Reset
        </Button>
        <Button variant="outline" onClick={() => void sendFilters(initial)}>
          <RefreshCw size={15} aria-hidden="true" /> Refresh
        </Button>
      </div>
    </form>
  );
}

export function LogsSection() {
  const session = useWorkspaceSession();
  const logs = useRemote<Logs>("console__logs");
  const [lookup, setLookup] = useState("");
  const lookupRef = useRef<HTMLInputElement>(null);
  const detailTriggerRef = useRef<HTMLElement>(null);
  const requestId = new URLSearchParams(useSyncExternalStore(subscribeLocation, locationSearch)).get("request");
  const state = logs.state;

  const [mountedAt] = useState(() => Date.now());
  const rows = useMemo(() => {
    if (!state) return [];
    const aged = {
      ...state,
      entries: state.entries.map((entry) =>
        entry.time > 0 ? { ...entry, ageDays: Math.max(0, Math.floor((mountedAt - entry.time) / 86_400_000)) } : entry,
      ),
    };
    return visible(aged);
  }, [state, mountedAt]);
  const allRows = useMemo(() => state?.entries ?? [], [state]);
  const detailRow = requestId ? allRows.find((row) => row.id === requestId) : undefined;

  const signedIn = session.state?.tag === "SignedIn";
  const filterSignature = state
    ? JSON.stringify([state.window, state.provider, state.model, state.keyName, state.showing.tag === "One" ? state.showing.status : ""])
    : "loading";

  function closeDetail() {
    navigateLogs(logPath, true);
  }

  function openDetail(id: string, trigger: HTMLElement | null) {
    detailTriggerRef.current = trigger;
    navigateLogs(detailPath(id));
  }

  function restoreDetailFocus(event: Event) {
    event.preventDefault();
    const trigger = detailTriggerRef.current;
    detailTriggerRef.current = null;
    (trigger?.isConnected ? trigger : lookupRef.current)?.focus();
  }

  return (
    <div data-log-part="root" className="grid min-w-0 gap-4 pb-7">
      <WorkspaceHeading
        icon={List}
        title="Request logs"
        description="Find inference requests and review routing, timing, token usage, and charges."
      >
        <Button asChild variant="outline">
          <a href="/console/usage">
            <Activity size={16} aria-hidden="true" /> View usage
          </a>
        </Button>
      </WorkspaceHeading>
      {!signedIn ? (
        <Card>
          <p className={captionClass}>Connect a Solana wallet to view your request logs.</p>
        </Card>
      ) : (
        <>
          <Card asChild>
            <section aria-label="Request log controls">
              <form
                className="flex flex-wrap items-end gap-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  const id = lookup.trim().toLowerCase();
                  const trigger = document.activeElement;
                  if (id) openDetail(id, trigger instanceof HTMLElement && event.currentTarget.contains(trigger) ? trigger : lookupRef.current);
                }}
              >
                <div className="grid min-w-0 flex-1 basis-60 gap-1">
                  <span className="text-sm font-medium text-muted-foreground">Find a request by reference</span>
                  <SearchField
                    ref={lookupRef}
                    id="log-lookup-input"
                    aria-label="Find a request by reference"
                    placeholder="Paste a request reference"
                    minLength={20}
                    maxLength={80}
                    pattern="[a-zA-Z0-9\-]{20,80}"
                    spellCheck={false}
                    autoComplete="off"
                    required
                    value={lookup}
                    onChange={(event) => setLookup(event.target.value)}
                  />
                </div>
                <Button type="submit" variant="outline">
                  <Search size={16} aria-hidden="true" /> Find request
                </Button>
              </form>
              <FilterPanel
                label="Filter requests"
                active={
                  state
                    ? [
                        state.window !== "Week",
                        !!state.provider,
                        !!state.model,
                        !!state.keyName,
                        state.showing.tag !== "AnyStatus",
                      ].filter(Boolean).length
                    : 0
                }
                className="grid min-w-0 gap-3"
              >
                <FiltersForm key={filterSignature} initial={state ? machineDraft(state) : defaults} logs={logs} />
              </FilterPanel>
            </section>
          </Card>
          <LogResults key={state ? windowDays[state.window] + state.provider + state.model + state.keyName + state.showing.tag : "loading"} rows={rows} error={logs.error} open={openDetail} />
          {requestId && <RequestDetail key={requestId} id={requestId} row={detailRow} loaded={state !== undefined} close={closeDetail} restoreFocus={restoreDetailFocus} />}
        </>
      )}
    </div>
  );
}
