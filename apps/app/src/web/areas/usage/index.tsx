// spec/app/usage.md, "Story: Roll usage up"
import { CopyButton } from "../../../components/CopyButton.tsx";
import { ArrowUpRight, BarChart3, Download } from "lucide-react";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { Table, Select, Alert, Button, Card, cn } from "@repo/ui";
import type { Page } from "../../../../gen/app__nav.ts";
import { totals as rollUsage, within, type Row, type Status, type Totals } from "../../../../gen/app__usage.ts";
import { catalog } from "../../../../gen/app__console__catalog.ts";
import { balanceOf } from "../../../../gen/app__billing__ledger.ts";
import { useRemote } from "../../remote.ts";
import { ConsoleFrame } from "../console/frame.tsx";
import { useSession } from "../../session.ts";
import {
  FilterPanel,
  WorkspaceHeading,
  creditBalance,
  creditDecimal,
  date,
  day,
  mobileCardTable,
  shortDate,
} from "../console/bits.tsx";
import { providerIds, providerNames } from "../console/logs-shared.tsx";

const usageCount = new Intl.NumberFormat("en-US");
const usagePercent = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 1 });
const usageModelNames = new Map<string, string>(
  catalog.flatMap((model) => model.routes.map((route) => [route.modelId, model.name])),
);
const usageModelName = (id: string) => usageModelNames.get(id) ?? id;
const usageChartMetrics = ["Spend", "Requests", "Tokens", "Errors", "Cached input"] as const;
const usageGroups = ["Model", "Provider", "Key"] as const;
type UsageGroup = (typeof usageGroups)[number];
type UsageMetric = (typeof usageChartMetrics)[number];
type UsageRange = 7 | 30 | 90;
type ChartView = "Chart" | "Table";
type UsageFilterValues = { provider: string; model: string; key: string; status: string };
type BreakdownEntry = Totals & { id: string; label: string };
type UsageStat = { label: string; value: string; description?: string };
const breakdownOrders = { spend: "Highest spend", requests: "Most requests", failed: "Most errors", held: "Most held credit", name: "Name" } as const;
type BreakdownOrder = keyof typeof breakdownOrders;
const noUsageFilters: UsageFilterValues = { provider: "", model: "", key: "", status: "" };
const usageStates: Record<Status, string> = { Complete: "Completed", Failed: "Failed", Pending: "Reserved", Unreported: "Under review" };
const providerIdsByMachine: Record<Row["provider"], string> = { NearAI: "near-ai", Phala: "phala", Tinfoil: "tinfoil", Nureta: "nureta" };
const statusValues: Record<string, Status> = { complete: "Complete", failed: "Failed", pending: "Pending", unreported: "Unreported" };
const statusNames: Record<Status, string> = { Complete: "complete", Failed: "failed", Pending: "pending", Unreported: "unreported" };
const captionClass = "text-sm text-muted-foreground";
const controlLabelClass = "grid gap-1 text-sm text-muted-foreground";
const tableWrapClass = "overflow-x-auto rounded-md border border-border";
const tableClass = "w-full border-collapse text-left text-sm";
const tableHeadClass = "border-b border-border px-3 py-2 font-mono text-xs font-medium uppercase tracking-wide text-muted-foreground";
const tableCellClass = "border-b border-border px-3 py-3 align-top whitespace-nowrap";

function usageKey(row: Row) {
  return row.keyId ? "key:" + row.keyId : "label:" + row.keyName;
}

function providerP95(rows: readonly Row[]) {
  const durations = rows.flatMap(({ providerMs }) => (providerMs < 0 ? [] : [providerMs])).sort((a, b) => a - b);
  return { samples: durations.length, value: durations[Math.ceil(durations.length * 0.95) - 1] };
}

function usageMetricValue(totals: Totals, metric: UsageMetric) {
  switch (metric) {
    case "Spend": return totals.spend;
    case "Requests": return totals.requests;
    case "Tokens": return totals.input + totals.output;
    case "Errors": return totals.failed;
    case "Cached input": return totals.cacheSamples ? totals.cached : undefined;
  }
}

function usageRange(value: string): UsageRange {
  if (value === "7") return 7;
  if (value === "90") return 90;
  return 30;
}

function usageMetric(value: string): UsageMetric {
  return usageChartMetrics.find((metric) => metric === value) ?? "Spend";
}

function breakdownOrder(value: string): BreakdownOrder {
  return value === "requests" || value === "failed" || value === "held" || value === "name" ? value : "spend";
}

function csvCell(value: string | number) {
  const text = String(value);
  const safe = typeof value === "string" && /^[\s\uFEFF]*[=+\-@\t\r\n]/.test(text) ? "'" + text : text;
  return /[",\r\n]/.test(safe) ? '"' + safe.replaceAll('"', '""') + '"' : safe;
}

function usageCsv(rows: readonly Row[]) {
  return (
    [
      "time_utc,request_id,provider,model,key_name,key_id,status,input_tokens,cached_input_tokens,output_tokens,charged_usd,held_usd,provider_duration_ms",
      ...rows.map((row) =>
        [
          new Date(row.time).toISOString(),
          row.id,
          providerIdsByMachine[row.provider],
          row.model,
          row.keyName,
          row.keyId,
          statusNames[row.status],
          row.input,
          row.cached >= 0 ? row.cached : "",
          row.output,
          row.status === "Complete" ? creditDecimal(row.cost) : "0",
          row.status === "Pending" || row.status === "Unreported" ? creditDecimal(row.cost) : "0",
          row.providerMs >= 0 ? row.providerMs : "",
        ]
          .map(csvCell)
          .join(","),
      ),
    ].join("\r\n") + "\r\n"
  );
}

function Segmented<T extends string>({
  label,
  options,
  value,
  onChoose,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChoose: (value: T) => void;
}) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-md border border-border bg-card p-1" aria-label={label}>
      {options.map((option) => (
        <Button variant="ghost" size="auto"
          type="button"
          key={option.value}
          aria-pressed={option.value === value}
          className={cn(
            "rounded-sm px-2.5 py-1.5 text-xs font-medium transition-colors",
            option.value === value ? "bg-secondary text-secondary-foreground" : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
          )}
          onClick={() => onChoose(option.value)}
        >
          {option.label}
        </Button>
      ))}
    </div>
  );
}

function UsageMax({ days, hasUsage }: { days: number; hasUsage: boolean }) {
  return (
    <Card asChild>
      <section aria-labelledby="usagemax-heading">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2 id="usagemax-heading" className="text-base font-semibold">Export to UsageMax</h2>
            <p className={captionClass}>Download up to 100 settled requests from the selected date range as a JSON file for import into UsageMax.</p>
          </div>
          <Button asChild variant="outline" size="sm">
            <a href="https://usagemax.com/docs" target="_blank" rel="noreferrer">
              UsageMax docs <ArrowUpRight size={15} aria-hidden />
            </a>
          </Button>
        </div>
        {hasUsage ? (
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="secondary">
              <a href={"/api/sonnely/usage-max?days=" + days}>
                <Download size={16} aria-hidden /> Download UsageMax JSON
              </a>
            </Button>
          </div>
        ) : (
          <p className={captionClass}>Completed inference requests will appear here when they settle.</p>
        )}
      </section>
    </Card>
  );
}

function UsageFiltersPanel({
  filters,
  modelIds,
  keyOptions,
  rowCount,
  sourceCount,
  stateReady,
  onChange,
  onClear,
}: {
  filters: UsageFilterValues;
  modelIds: string[];
  keyOptions: readonly (readonly [string, string])[];
  rowCount: number;
  sourceCount: number;
  stateReady: boolean;
  onChange: (field: keyof UsageFilterValues, value: string) => void;
  onClear: () => void;
}) {
  const providerFilterRef = useRef<HTMLSelectElement>(null);
  const filtered = Object.values(filters).some(Boolean);
  return (
    <Card asChild>
      <section aria-label="Usage filters" className="gap-3 p-4">
        <FilterPanel label="Filter usage" active={Object.values(filters).filter(Boolean).length}>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <label className={controlLabelClass}>Provider<Select ref={providerFilterRef} className="min-w-0 px-2" value={filters.provider} onChange={(event) => onChange("provider", event.target.value)}><option value="">All providers</option>{providerIds.map((id) => <option key={id} value={id}>{providerNames[id]}</option>)}</Select></label>
            <label className={controlLabelClass}>Model<Select className="min-w-0 px-2" value={filters.model} onChange={(event) => onChange("model", event.target.value)}><option value="">All models</option>{filters.model && !modelIds.includes(filters.model) && <option value={filters.model}>{usageModelName(filters.model)}</option>}{modelIds.map((id) => <option key={id} value={id}>{usageModelName(id)}</option>)}</Select></label>
            <label className={controlLabelClass}>API key<Select className="min-w-0 px-2" value={filters.key} onChange={(event) => onChange("key", event.target.value)}><option value="">All keys</option>{filters.key && !keyOptions.some(([key]) => key === filters.key) && <option value={filters.key}>Selected key</option>}{keyOptions.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</Select></label>
            <label className={controlLabelClass}>Status<Select className="min-w-0 px-2" value={filters.status} onChange={(event) => onChange("status", event.target.value)}><option value="">All statuses</option>{Object.entries(statusValues).map(([value, status]) => <option key={value} value={value}>{usageStates[status]}</option>)}</Select></label>
          </div>
          {stateReady && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <p className={captionClass} role="status">{usageCount.format(rowCount)} of {usageCount.format(sourceCount)} requests shown.</p>
              {filtered && <Button variant="outline" size="sm" onClick={() => { onClear(); providerFilterRef.current?.focus(); }}>Clear filters</Button>}
            </div>
          )}
        </FilterPanel>
      </section>
    </Card>
  );
}

function UsageStats({ stats }: { stats: UsageStat[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 max-[361px]:grid-cols-1 xl:grid-cols-4" role="group" aria-label="Usage summary">
      {stats.map(({ label, value, description }) => (
        <Card className="gap-2 p-4" key={label}>
          <span className="font-mono text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</span>
          <strong className="break-words text-2xl font-semibold tabular-nums">{value}</strong>
          {description && <small className="text-sm text-muted-foreground">{description}</small>}
        </Card>
      ))}
    </div>
  );
}

function UsageChart({
  metric,
  range,
  view,
  series,
  rowsPresent,
  hasMetric,
  activityStatus,
  onMetric,
  onView,
}: {
  metric: UsageMetric;
  range: UsageRange;
  view: ChartView;
  series: { time: number; value: number | undefined }[];
  rowsPresent: boolean;
  hasMetric: boolean;
  activityStatus: string;
  onMetric: (metric: UsageMetric) => void;
  onView: (view: ChartView) => void;
}) {
  const high = Math.max(1, ...series.map((point) => point.value ?? 0));
  const metricValue = (value: number | undefined) => (value === undefined ? "—" : metric === "Spend" ? creditBalance(value) : usageCount.format(value));
  return (
    <Card asChild>
      <section aria-labelledby="usage-chart-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="usage-chart-heading" className="text-base font-semibold">{metric} by day</h2>
          <div className="flex flex-wrap items-end gap-2">
            <label className={controlLabelClass}>Chart metric<Select className="min-w-0 px-2" value={metric} onChange={(event) => onMetric(usageMetric(event.target.value))}>{usageChartMetrics.map((value) => <option key={value}>{value}</option>)}</Select></label>
            <Segmented label="Chart view" value={view} onChoose={onView} options={[{ value: "Chart", label: "Chart" }, { value: "Table", label: "Table" }]} />
          </div>
        </div>
        {!rowsPresent || !hasMetric ? (
          <div className="flex h-60 flex-col items-center justify-center gap-3 text-center text-muted-foreground">
            <BarChart3 size={23} aria-hidden="true" />
            <p role="status">{!rowsPresent ? activityStatus : "No cached input measurements in this view."}</p>
          </div>
        ) : view === "Chart" ? (
          <>
            <div className="flex h-60 items-end gap-0.5 border-b border-border" role="img" aria-label={metric + " by day over the last " + range + " days"}>
              {series.map(({ time, value }) => (
                <span
                  key={time}
                  title={shortDate(time) + " · " + metricValue(value)}
                  className={cn("min-w-px flex-1 rounded-t-sm", value ? "bg-primary/70" : "bg-muted")}
                  style={{ height: value ? Math.max(1, (value / high) * 100) + "%" : "1px" }}
                />
              ))}
            </div>
            <div className="flex justify-between gap-3 text-sm text-muted-foreground"><span>{shortDate(series[0].time)}</span><span>{shortDate(series[range - 1].time)}</span></div>
          </>
        ) : (
          <div className={cn(tableWrapClass, "max-h-80 overflow-y-auto")}>
            <Table className={tableClass}>
              <thead><tr><th scope="col" className={tableHeadClass}>Date (UTC)</th><th scope="col" className={tableHeadClass}>{metric}</th></tr></thead>
              <tbody>{series.map(({ time, value }) => <tr key={time}><th scope="row" className={cn(tableCellClass, "font-medium")}>{date(time)}</th><td className={tableCellClass}>{metricValue(value)}</td></tr>)}</tbody>
            </Table>
          </div>
        )}
      </section>
    </Card>
  );
}

function UsageBreakdown({
  group,
  order,
  entries,
  activityStatus,
  onGroup,
  onOrder,
}: {
  group: UsageGroup;
  order: BreakdownOrder;
  entries: BreakdownEntry[];
  activityStatus: string;
  onGroup: (group: UsageGroup) => void;
  onOrder: (order: BreakdownOrder) => void;
}) {
  return (
    <Card asChild>
      <section aria-labelledby="request-breakdown">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="request-breakdown" className="text-base font-semibold">Request breakdown</h2>
          <div className="flex flex-wrap items-end gap-2">
            <Segmented label="Group usage" value={group} onChoose={onGroup} options={usageGroups.map((value) => ({ value, label: "By " + value.toLowerCase() }))} />
            <label className={controlLabelClass}>Sort groups<Select className="min-w-0 px-2" value={order} onChange={(event) => onOrder(breakdownOrder(event.target.value))}>{Object.entries(breakdownOrders).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select></label>
          </div>
        </div>
        {entries.length ? (
          <div data-usage="card-table" className={cn(tableWrapClass, mobileCardTable)} role="region" aria-labelledby="request-breakdown" tabIndex={0}>
            <Table className={tableClass}>
              <thead><tr>{[group, "Requests", "Failed", "Input", "Cached input", "Output", "Spend", "Held"].map((value) => <th scope="col" className={tableHeadClass} key={value}>{value}</th>)}</tr></thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={entry.id}>
                    <th scope="row" className={cn(tableCellClass, "font-medium whitespace-normal")}>{entry.label}</th>
                    <td data-label="Requests" className={tableCellClass}>{usageCount.format(entry.requests)}</td>
                    <td data-label="Failed" className={tableCellClass}>{usageCount.format(entry.failed)}</td>
                    <td data-label="Input" className={tableCellClass}>{usageCount.format(entry.input)}</td>
                    <td data-label="Cached input" className={tableCellClass}>{entry.cacheSamples ? usageCount.format(entry.cached) : "—"}</td>
                    <td data-label="Output" className={tableCellClass}>{usageCount.format(entry.output)}</td>
                    <td data-label="Spend" className={tableCellClass}>{creditBalance(entry.spend)}</td>
                    <td data-label="Held" className={tableCellClass}>{creditBalance(entry.held)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        ) : <p className={captionClass}>{activityStatus}</p>}
      </section>
    </Card>
  );
}

function RecentRequests({ rows }: { rows: Row[] }) {
  return (
    <Card asChild>
      <section aria-labelledby="recent-request-references">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="recent-request-references" className="text-base font-semibold">Recent requests</h2>
          <a className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline" href="/console/logs">Open request logs <ArrowUpRight size={15} aria-hidden="true" /></a>
        </div>
        <div data-usage="card-table" className={cn(tableWrapClass, mobileCardTable)} role="region" aria-labelledby="recent-request-references" tabIndex={0}>
          <Table className={tableClass}>
            <thead><tr><th scope="col" className={tableHeadClass}>Request</th><th scope="col" className={tableHeadClass}>Tokens</th><th scope="col" className={tableHeadClass}>Billing</th></tr></thead>
            <tbody>
              {rows.slice(0, 25).map((row) => (
                <tr key={row.id}>
                  <th scope="row" className={cn(tableCellClass, "font-medium whitespace-normal")}>
                    {usageModelName(row.model)}
                    <div className="mt-1 flex flex-wrap items-center gap-1 text-sm font-normal text-muted-foreground">
                      {date(row.time)} · {providerNames[providerIdsByMachine[row.provider]]} · <CopyButton variant="ghost" value={row.id} label="Copy request reference" />
                    </div>
                    <a className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline" href={"/console/logs?request=" + encodeURIComponent(row.id)}>View request details</a>
                  </th>
                  <td data-label="Tokens" className={tableCellClass}>{(row.input + row.output).toLocaleString()}</td>
                  <td data-label="Billing" className={tableCellClass}>{row.status === "Complete" ? `Charged ${creditBalance(row.cost)}` : row.status === "Failed" ? "Released" : `${row.status === "Unreported" ? "Under review" : "Reserved"} · ${creditBalance(row.cost)}`}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
        <a className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline" href="/contact">Get help with a charge <ArrowUpRight size={15} aria-hidden /></a>
      </section>
    </Card>
  );
}

function UsageConsole() {
  const session = useSession();
  const { state, error, receivedAt } = useRemote("usage");
  const ledger = useRemote("billing-ledger");
  const [range, setRange] = useState<UsageRange>(30);
  const [metric, setMetric] = useState<UsageMetric>("Spend");
  const [group, setGroup] = useState<UsageGroup>("Model");
  const [view, setView] = useState<ChartView>("Chart");
  const [order, setOrder] = useState<BreakdownOrder>("spend");
  const [filters, setFilters] = useState(noUsageFilters);
  const [interactedAt, setInteractedAt] = useState(Date.now);
  const signedIn = session.state?.tag === "SignedIn";
  const wallet = session.state?.tag === "SignedIn" ? session.state.wallet : undefined;
  const allRows = useMemo(() => state?.rows ?? [], [state]);
  const boundedAt = Math.max(interactedAt, receivedAt ?? 0);
  const ranged = useMemo(() => within(allRows, boundedAt - range * 86_400_000), [allRows, boundedAt, range]);
  const source = signedIn ? ranged : [];
  const filtered = Object.values(filters).some(Boolean);
  const rows = filtered
    ? source.filter((row) =>
        (!filters.provider || providerIdsByMachine[row.provider] === filters.provider) &&
        (!filters.model || row.model === filters.model) &&
        (!filters.key || usageKey(row) === filters.key) &&
        (!filters.status || row.status === statusValues[filters.status]),
      )
    : source;
  const loading = signedIn && !state && !error;
  const activityStatus = !signedIn ? "Connect a wallet to see request activity." : loading ? "Loading activity…" : state ? (filtered ? "No requests match these filters." : "No activity in this period.") : "Activity is unavailable.";

  const modelIds = [...new Set(source.map((row) => row.model))].sort((a, b) => usageModelName(a).localeCompare(usageModelName(b)) || a.localeCompare(b));
  const keyNames = new Map<string, string>();
  for (const row of source) if (!keyNames.has(usageKey(row))) keyNames.set(usageKey(row), row.keyName);
  const keyNameCounts = new Map<string, number>();
  for (const label of keyNames.values()) keyNameCounts.set(label, (keyNameCounts.get(label) ?? 0) + 1);
  const keyOptions = Array.from(keyNames, ([key, name]) => {
    const label = (keyNameCounts.get(name) ?? 0) > 1 && key.startsWith("key:") ? `${name} · ${key.slice(-6)}` : name;
    return [key, label] as const;
  }).sort((left, right) => left[1].localeCompare(right[1]));
  const keyLabels = new Map(keyOptions);
  const updateFilter = (field: keyof UsageFilterValues, value: string) => {
    setInteractedAt(Date.now());
    setFilters((current) => ({ ...current, [field]: value }));
  };

  function withCurrentTime<Value>(update: (value: Value) => void) {
    return (value: Value) => {
      setInteractedAt(Date.now());
      update(value);
    };
  }

  const displayState = signedIn ? state : undefined;
  const totals = rollUsage(rows);
  const resolved = totals.complete + totals.failed;
  const providerDuration = providerP95(rows);
  const balance = signedIn && ledger.state && wallet ? balanceOf(ledger.state, wallet) : undefined;
  const stats: UsageStat[] = [
    { label: "Credit balance", value: balance === undefined ? "—" : creditBalance(balance), description: "Available workspace credits" },
    { label: "Spend", value: displayState ? creditBalance(totals.spend) : "—", description: "Settled charges" },
    { label: "Requests", value: displayState ? usageCount.format(totals.requests) : "—", description: displayState ? `${usageCount.format(totals.failed)} failed` : undefined },
    { label: "Tokens", value: displayState ? usageCount.format(totals.input + totals.output) : "—", description: "Input and output combined" },
    { label: "Success rate", value: resolved ? usagePercent.format(totals.complete / resolved) : "—", description: `${usageCount.format(resolved)} resolved requests` },
    { label: "Held credits", value: displayState ? creditBalance(totals.held) : "—", description: "Reserved or under review" },
    { label: "Cached input", value: totals.cacheSamples ? usageCount.format(totals.cached) : "—", description: totals.cacheSamples ? `${usageCount.format(totals.cacheSamples)} requests reporting cache` : "No cache measurements" },
    { label: "Provider duration p95", value: providerDuration.value === undefined ? "—" : providerDuration.value < 1000 ? `${providerDuration.value} ms` : `${(providerDuration.value / 1000).toFixed(2)} s`, description: providerDuration.samples ? `${usageCount.format(providerDuration.samples)} measured requests` : "No duration measurements" },
  ];
  const grouped = Map.groupBy(rows, (row) => (group === "Model" ? row.model : group === "Provider" ? providerIdsByMachine[row.provider] : usageKey(row)));
  const breakdown = Array.from(grouped, ([id, entries]) => ({
    id,
    label: group === "Model" ? usageModelName(id) : group === "Provider" ? (providerNames[id] ?? id) : (keyLabels.get(id) ?? entries[0].keyName),
    ...rollUsage(entries),
  })).sort((a, b) => (order === "name" ? 0 : b[order] - a[order]) || a.label.localeCompare(b.label));

  const daily = Map.groupBy(rows, (row) => day(row.time));
  const series = Array.from({ length: range }, (_, index) => {
    const time = boundedAt - (range - index - 1) * 86_400_000;
    const value = usageMetricValue(rollUsage(daily.get(day(time)) ?? []), metric);
    return { time, value };
  });
  const hasMetric = series.some((point) => point.value !== undefined);

  function exportCsv() {
    const url = URL.createObjectURL(new Blob([usageCsv(rows)], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "sonnely-usage-" + day(Date.now()) + ".csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="grid min-w-0 gap-4">
      <WorkspaceHeading icon={BarChart3} title="Usage" description="Track charges, tokens, and request performance. Dates use UTC.">
        <Button variant="outline" size="sm" disabled={!rows.length} onClick={exportCsv}>
          <Download size={15} aria-hidden="true" /> Export CSV
        </Button>
        <label className={controlLabelClass}>
          Date range
          <Select className="min-w-0 px-2" value={range} onChange={(event) => withCurrentTime(setRange)(usageRange(event.target.value))}>
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </Select>
        </label>
      </WorkspaceHeading>
      {error && <Alert variant="destructive">{error}</Alert>}
      {signedIn && (
        <UsageFiltersPanel
          filters={filters}
          modelIds={modelIds}
          keyOptions={keyOptions}
          rowCount={rows.length}
          sourceCount={source.length}
          stateReady={state !== undefined}
          onChange={updateFilter}
          onClear={() => withCurrentTime(setFilters)(noUsageFilters)}
        />
      )}
      <UsageStats stats={stats} />
      <UsageChart metric={metric} range={range} view={view} series={series} rowsPresent={rows.length > 0} hasMetric={hasMetric} activityStatus={activityStatus} onMetric={withCurrentTime(setMetric)} onView={withCurrentTime(setView)} />
      <UsageBreakdown group={group} order={order} entries={breakdown} activityStatus={activityStatus} onGroup={withCurrentTime(setGroup)} onOrder={withCurrentTime(setOrder)} />
      {rows.length > 0 && <RecentRequests rows={rows} />}
      {signedIn && displayState && <UsageMax days={range} hasUsage={source.some((row) => row.status === "Complete")} />}
    </div>
  );
}

/**
 * @model spec/app/usage.md
 * @design packages/design-system/design.md#layout-and-effects
 */
export function UsageRoute() {
  return <ConsoleFrame section="Usage"><UsageConsole /></ConsoleFrame>;
}

export function render(page: Page): ReactNode {
  if (page.tag !== "Console" || page.section !== "Usage") return null;
  return <UsageRoute />;
}
