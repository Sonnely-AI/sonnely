// spec/app/admin/index.md, "What the admin reads elsewhere"
import { CopyButton } from "../../../components/CopyButton.tsx";
import { useMemo, useState, type ReactNode } from "react";
import { Select, Button, Checkbox, Label } from "@repo/ui";
import { ChevronDown, Download, RefreshCw, Search } from "lucide-react";
import { creditBalance, creditDecimal } from "../billing/shared.tsx";
import { models } from "./model-display.ts";
import { shorten } from "../console/bits.tsx";
import { providerIds, providerNames, type ProviderId } from "../console/playground-data.ts";
import { SearchField } from "../../search.tsx";
import {
  localTime,
  outcomes,
  traceStates,
  type Trace,
} from "./crm/shared.tsx";
import { readTraces } from "./api.ts";
import { useAdminRead } from "./use-admin-read.ts";
import { EmptyState, Pill, Skeleton, Toolbar, usePollingSnapshot } from "./ui.tsx";

const tones = { pending: "warn", complete: "ok", failed: "error", unreported: "muted" } as const;
const ranges = {
  all: "All time",
  "24h": "Last 24 hours",
  "7d": "Last 7 days",
  "30d": "Last 30 days",
} as const;
const rangeMs = { "24h": 86_400_000, "7d": 604_800_000, "30d": 2_592_000_000 } as const;

type Range = keyof typeof ranges;

const isRange = (value: string): value is Range => Object.hasOwn(ranges, value);
const isProviderId = (value: string): value is ProviderId => providerIds.some((id) => id === value);
const isTraceStatus = (value: string): value is keyof typeof traceStates => Object.hasOwn(traceStates, value);

function statusView(status: string) {
  if (isTraceStatus(status)) return { tone: tones[status], label: traceStates[status] };
  return { tone: "muted" as const, label: status };
}

function providerName(provider: string) {
  return isProviderId(provider) ? providerNames[provider] : "NEAR AI";
}

function csvCell(value: string) {
  return /[",\n]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value;
}

function exportCsv(rows: Trace[]) {
  const lines = rows.map((row) =>
    [
      new Date(row.started).toISOString(),
      row.wallet,
      row.model,
      row.provider,
      row.status,
      creditDecimal(row.cost),
      String(row.input),
      String(row.output),
    ]
      .map(csvCell)
      .join(","),
  );
  const blob = new Blob(["time,wallet,model,provider,status,cost,input,output\n" + lines.join("\n") + "\n"], {
    type: "text/csv",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "traces-" + new Date().toISOString().slice(0, 10) + ".csv";
  link.click();
  URL.revokeObjectURL(url);
}

export function TraceList({
  rows,
  onOpenCustomer,
  compact = false,
  toolbar,
}: {
  rows: Trace[];
  onOpenCustomer?: (id: string) => void;
  compact?: boolean;
  toolbar?: ReactNode;
}) {
  return (
    <div className="grid min-w-0 gap-4">
      {!compact && toolbar}
      {rows.length ? (
        <div className="grid min-w-0 gap-3">
          {rows.map((row) => {
            const status = statusView(row.status);
            return (
              <details key={row.id} className="group min-w-0 rounded-lg border border-border bg-card p-3 text-card-foreground shadow-sm">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
                  <span className="grid min-w-0 gap-1">
                    <strong className="break-words text-sm font-medium">
                      {models.find((item) => item.id === row.model)?.name ?? row.model}
                    </strong>
                    <span className="break-words text-sm text-muted-foreground">
                      {localTime(row.started)} · {row.keyName} · {providerName(row.provider)}
                      {row.wallet ? " · " + shorten(row.wallet) : ""}
                    </span>
                    <span className="break-words text-sm text-foreground tabular-nums">
                      {creditBalance(row.cost)}
                      {row.settled !== undefined &&
                        " · " + ((row.settled - row.started) / 1000).toFixed(2) + " s"}
                      {" · "}
                      {row.input.toLocaleString()} / {row.output.toLocaleString()} tokens
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <Pill tone={status.tone}>{status.label}</Pill>
                    <ChevronDown aria-hidden="true" size={16} className="text-muted-foreground transition-transform group-open:rotate-180" />
                  </span>
                </summary>
                <dl className="mb-3 mt-3 grid grid-cols-1 gap-3 border-t border-border pt-3 sm:grid-cols-2 xl:grid-cols-3">
                  <div className="grid min-w-0 gap-1">
                    <dt className="text-xs font-medium text-muted-foreground">Request ID</dt>
                    <dd className="break-all text-sm">
                      <code className="font-mono text-xs">{row.id}</code>
                    </dd>
                  </div>
                  <div className="grid min-w-0 gap-1">
                    <dt className="text-xs font-medium text-muted-foreground">Provider request</dt>
                    <dd className="break-all text-sm">
                      <code className="font-mono text-xs">{row.providerRequest ?? "Unavailable"}</code>
                    </dd>
                  </div>
                  <div className="grid min-w-0 gap-1">
                    <dt className="text-xs font-medium text-muted-foreground">Provider outcome</dt>
                    <dd className="break-words text-sm">
                      {(row.outcome && outcomes[row.outcome]) || "Unavailable"}
                    </dd>
                  </div>
                  <div className="grid min-w-0 gap-1">
                    <dt className="text-xs font-medium text-muted-foreground">Time to settlement</dt>
                    <dd className="text-sm tabular-nums">
                      {row.settled === undefined
                        ? "—"
                        : ((row.settled - row.started) / 1000).toFixed(2) + " s"}
                    </dd>
                  </div>
                  <div className="grid min-w-0 gap-1">
                    <dt className="text-xs font-medium text-muted-foreground">Tokens in / out</dt>
                    <dd className="text-sm tabular-nums">
                      {row.input.toLocaleString()} / {row.output.toLocaleString()}
                    </dd>
                  </div>
                  <div className="grid min-w-0 gap-1">
                    <dt className="text-xs font-medium text-muted-foreground">
                      {row.status === "pending" || row.status === "unreported"
                        ? "Held credit"
                        : "Customer charge"}
                    </dt>
                    <dd className="text-sm tabular-nums">{creditBalance(row.cost)}</dd>
                  </div>
                  <div className="grid min-w-0 gap-1">
                    <dt className="text-xs font-medium text-muted-foreground">Reconciled provider cost</dt>
                    <dd className="text-sm tabular-nums">—</dd>
                  </div>
                </dl>
                <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                  <CopyButton value={row.id} label="Copy request ID" />
                  {onOpenCustomer && (
                    <Button type="button" variant="outline" size="sm" onClick={() => onOpenCustomer(row.account)}>
                      Open customer
                    </Button>
                  )}
                </div>
              </details>
            );
          })}
        </div>
      ) : compact ? (
        <EmptyState title="No requests recorded" hint="Request history for this customer appears here." />
      ) : (
        <EmptyState
          title="No traces in this window"
          hint="Try a wider time range or clear the model, provider, and status filters."
        />
      )}
    </div>
  );
}

export function TracesPanel({ onOpenCustomer }: { onOpenCustomer?: (id: string) => void }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [model, setModel] = useState("");
  const [provider, setProvider] = useState("");
  const [range, setRange] = useState<{ value: Range; at: number }>({ value: "all", at: 0 });
  const [auto, setAuto] = useState(false);
  const [trail, setTrail] = useState<string[]>([]);
  const [manual, setManual] = useState({ revision: 0, at: 0 });
  const poll = usePollingSnapshot(30_000, auto);
  const revision = manual.revision + poll.revision;
  const cursor = trail.at(-1);
  const since = range.value === "all" ? undefined : Math.max(range.at, manual.at, poll.at) - rangeMs[range.value];

  function refresh() {
    const at = Date.now();
    setManual(({ revision }) => ({ revision: revision + 1, at }));
  }
  const filters = useMemo(() => {
    const params = new URLSearchParams({ filter: status, search });
    if (model) params.set("model", model);
    if (provider) params.set("provider", provider);
    if (since !== undefined) params.set("since", String(since));
    if (cursor) params.set("cursor", cursor);
    return params.toString();
  }, [status, search, model, provider, since, cursor]);
  const state = useAdminRead(readTraces, filters, revision);
  const page = state?.data;
  const rows = page?.page ?? [];
  const reset = () => setTrail([]);
  const chooseRange = (value: string) => {
    setRange({ value: isRange(value) ? value : "all", at: Date.now() });
    reset();
  };
  const toolbar = (
    <Toolbar>
      <Select
        className="min-w-0 max-w-full px-2"
        aria-label="Trace status"
        value={status}
        onChange={(event) => {
          setStatus(event.target.value);
          reset();
        }}
      >
        <option value="all">All statuses</option>
        {Object.entries(traceStates).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </Select>
      <Select
        className="min-w-0 max-w-full px-2"
        aria-label="Model"
        value={model}
        onChange={(event) => {
          setModel(event.target.value);
          reset();
        }}
      >
        <option value="">All models</option>
        {models.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
      </Select>
      <Select
        className="min-w-0 max-w-full px-2"
        aria-label="Provider"
        value={provider}
        onChange={(event) => {
          setProvider(event.target.value);
          reset();
        }}
      >
        <option value="">All providers</option>
        {providerIds.map((id) => (
          <option key={id} value={id}>
            {providerNames[id]}
          </option>
        ))}
      </Select>
      <form
        className="flex min-w-0 flex-[1_1_12rem] flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const text = new FormData(event.currentTarget).get("search");
          setSearch(typeof text === "string" ? text.trim() : "");
          reset();
        }}
      >
        <SearchField
          name="search"
          maxLength={80}
          aria-label="Search request traces"
          placeholder="Request ID"
        />
        <Button type="submit" variant="outline" size="sm" aria-label="Search traces">
          <Search size={16} />
        </Button>
      </form>
      <Select
        className="min-w-0 max-w-full px-2"
        aria-label="Time range"
        value={range.value}
        onChange={(event) => chooseRange(event.target.value)}
      >
        {Object.entries(ranges).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </Select>
      <Label className="inline-flex items-center gap-2 text-sm">
        <Checkbox checked={auto} onCheckedChange={(checked) => setAuto(checked === true)} />
        Auto 30s
      </Label>
      <Button type="button" variant="outline" size="sm" onClick={refresh}>
        <RefreshCw size={15} /> Refresh
      </Button>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={!rows.length}
        onClick={() => exportCsv(rows)}
      >
        <Download size={15} /> CSV
      </Button>
    </Toolbar>
  );
  return (
    <div className="grid min-w-0 gap-4">
      {state?.error || !page ? toolbar : null}
      {state?.error ? (
        <p className="text-sm text-destructive" role="alert">
          {state.error}
        </p>
      ) : !page ? (
        <Skeleton rows={6} />
      ) : (
        <TraceList rows={rows} onOpenCustomer={onOpenCustomer} toolbar={toolbar} />
      )}
      {page && !state?.error && (trail.length > 0 || !page.isDone) && (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!trail.length}
            onClick={() => setTrail(trail.slice(0, -1))}
          >
            Previous page
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={page.isDone}
            onClick={() => setTrail([...trail, page.continueCursor])}
          >
            Next page
          </Button>
        </div>
      )}
    </div>
  );
}
