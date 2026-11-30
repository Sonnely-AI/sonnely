// spec/app/models.md, "Story: Filter the catalog"; spec/app/console/catalog.md, "Story: Browse the catalog"
import { Button, cn, focusRing } from "@repo/ui";
import { ArrowUpRight, Check, ChevronDown, Copy, Terminal } from "lucide-react";
import { useState } from "react";
import type { CanonicalModel, CatalogIdentity } from "./catalog-groups.ts";

export type CatalogRateKind = "input" | "cache" | "output" | "request" | "session";

export interface CatalogRate {
  readonly kind: CatalogRateKind;
  readonly label: string;
  readonly value: number;
  readonly text: string;
}

export interface CatalogDisplayRoute {
  readonly endpoint: string;
  readonly endpointLabel: string;
  readonly endpointPath: string;
  readonly docsHref: string;
  readonly modelId: string;
  readonly chatHref?: string;
  readonly rates: readonly CatalogRate[];
}

export interface CatalogDisplayEntry extends CatalogIdentity {
  readonly key: string;
  readonly providerName: string;
  readonly privacyLabel: string;
  readonly workloadLabel: string;
  readonly detailHref: string;
  readonly mark: string;
  readonly status: CatalogStatus;
  readonly routes: readonly CatalogDisplayRoute[];
}

export interface CatalogStatus {
  readonly label: string;
  readonly tone: "ok" | "warn" | "info" | "muted";
}

const pageSize = 8;
const contextFormat = new Intl.NumberFormat("en");

const shortRateLabels: Record<CatalogRateKind, string> = {
  input: "input / 1M",
  cache: "cached / 1M",
  output: "output / 1M",
  request: "per request",
  session: "per session",
};

const statusTone = {
  ok: "text-ok",
  warn: "text-warn",
  info: "text-info",
  muted: "text-muted-foreground",
} as const;

const actionLink = cn(
  focusRing,
  "inline-flex min-h-7 items-center gap-1 rounded-sm font-mono text-xs font-medium whitespace-nowrap text-primary underline-offset-4 hover:underline",
);

function CopyInline({ value, label }: { value: string; label: string }) {
  const [status, setStatus] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus("copied");
    } catch {
      setStatus("copy failed");
    }
  }
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => void copy()}
      onBlur={() => setStatus("")}
      onPointerLeave={() => setStatus("")}
      aria-label={status || label}
      className="h-7 gap-1.5 px-2 font-mono text-xs text-muted-foreground"
    >
      {status === "copied" ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
      <span>{status || "copy id"}</span>
    </Button>
  );
}

function StatusReadout({ status }: { status: CatalogStatus }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 font-mono text-xs whitespace-nowrap", statusTone[status.tone])} data-tone={status.tone}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      {status.label}
    </span>
  );
}

function bestRate<T extends CatalogDisplayEntry>(group: CanonicalModel<T>, kind: CatalogRateKind) {
  let best: CatalogRate | undefined;
  for (const entry of group.entries) {
    for (const route of entry.routes) {
      for (const rate of route.rates) {
        if (rate.kind === kind && (!best || rate.value < best.value)) best = rate;
      }
    }
  }
  return best;
}

function priceMetrics<T extends CatalogDisplayEntry>(group: CanonicalModel<T>) {
  const input = bestRate(group, "input");
  const output = bestRate(group, "output");
  if (input || output) {
    return [
      { label: shortRateLabels.input, value: input?.text ?? "—" },
      { label: shortRateLabels.output, value: output?.text ?? "—" },
    ];
  }
  return (["request", "session", "cache"] as const).flatMap((kind) => {
    const rate = bestRate(group, kind);
    return rate ? [{ label: shortRateLabels[kind], value: rate.text }] : [];
  }).slice(0, 2);
}

function entryStatus<T extends CatalogDisplayEntry>(
  entry: T,
  statuses: ReadonlyMap<string, CatalogStatus> | undefined,
): CatalogStatus {
  return statuses?.get(entry.key) ?? entry.status;
}

function groupStatus<T extends CatalogDisplayEntry>(
  group: CanonicalModel<T>,
  statuses: ReadonlyMap<string, CatalogStatus> | undefined,
) {
  const statusesForGroup = group.entries.map((entry) => entryStatus(entry, statuses));
  return (
    statusesForGroup.find((status) => status.tone === "ok") ??
    statusesForGroup.find((status) => status.tone === "info") ??
    entryStatus(group.representative, statuses)
  );
}

function Pagination({
  page,
  pageCount,
  choose,
}: {
  page: number;
  pageCount: number;
  choose: (page: number) => void;
}) {
  if (pageCount < 2) return null;
  return (
    <nav className="flex items-center gap-2 font-mono text-xs" aria-label="Catalog pages">
      <Button type="button" variant="outline" size="sm" disabled={page === 1} onClick={() => choose(page - 1)}>
        ← prev
      </Button>
      <span className="px-1 text-muted-foreground" data-catalog-page>
        page {page} / {pageCount}
      </span>
      <Button type="button" variant="outline" size="sm" disabled={page === pageCount} onClick={() => choose(page + 1)}>
        next →
      </Button>
    </nav>
  );
}

function ProviderEntry({
  entry,
  status,
}: {
  entry: CatalogDisplayEntry;
  status: CatalogStatus;
}) {
  const context = entry.context ? contextFormat.format(entry.context) + " tokens" : "context unpublished";
  return (
    <section className="grid gap-3 rounded-md border border-border bg-card p-3" data-provider-entry>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 className="text-sm font-semibold text-foreground">{entry.providerName}</h4>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {entry.privacyLabel} · {context}
          </p>
          <code className="mt-1 block overflow-hidden font-mono text-xs text-ellipsis whitespace-nowrap text-muted-foreground">{entry.upstreamId}</code>
        </div>
        <div className="flex items-center gap-3">
          <StatusReadout status={status} />
          <a className={actionLink} href={entry.detailHref}>
            details <ArrowUpRight size={12} aria-hidden="true" />
          </a>
        </div>
      </header>
      {entry.routes.length ? (
        <ul className="grid list-none divide-y divide-border border-t border-border" role="list">
          {entry.routes.map((route) => (
            <li className="grid gap-3 py-3 lg:grid-cols-5 lg:items-center" key={route.endpoint + "/" + route.modelId}>
              <div className="min-w-0 lg:col-span-2">
                <a
                  className={actionLink}
                  href={route.docsHref}
                  aria-label={`/${route.endpointPath} · ${route.endpointLabel} guide`}
                >
                  /{route.endpointPath}
                </a>
                <span className="mt-0.5 block text-sm text-muted-foreground">{route.endpointLabel}</span>
                {route.modelId !== entry.upstreamId && <code className="mt-0.5 block overflow-hidden font-mono text-xs text-ellipsis whitespace-nowrap text-muted-foreground">{route.modelId}</code>}
              </div>
              <ul className="flex list-none flex-wrap gap-x-4 gap-y-1 font-mono text-xs text-muted-foreground lg:col-span-2" role="list">
                {route.rates.map((rate) => (
                  <li key={rate.kind}>
                    <strong className="font-medium text-foreground tabular-nums">{rate.text}</strong> {rate.label}
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2 lg:justify-end">
                {route.chatHref && (
                  <a href={route.chatHref} className={actionLink}>
                    open in chat <ArrowUpRight size={12} aria-hidden="true" />
                  </a>
                )}
                <CopyInline value={route.modelId} label={`Copy ID for ${entry.name} on ${entry.providerName}`} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t border-border pt-3">
          <strong className="font-mono text-xs uppercase tracking-wide text-muted-foreground">provider catalog only</strong>
          <span className="text-sm text-muted-foreground">{entry.workloadLabel}</span>
        </div>
      )}
    </section>
  );
}

function ModelCard({
  group,
  statuses,
}: {
  group: CanonicalModel<CatalogDisplayEntry>;
  statuses: ReadonlyMap<string, CatalogStatus> | undefined;
}) {
  const representative = group.representative;
  const modelId = representative.routes[0]?.modelId ?? representative.upstreamId;
  const chatRoute = group.entries.flatMap((entry) => entry.routes).find((route) => route.chatHref);
  const status = groupStatus(group, statuses);
  const endpointLabels = [...new Set(group.entries.flatMap((entry) => entry.routes.map((route) => route.endpointLabel)))];
  const providerText = group.providers.length === 1 ? "1 provider" : `${group.providers.length} providers`;
  const routeText = group.routeCount === 1 ? "1 routed endpoint" : `${group.routeCount} routed endpoints`;
  const metrics = [
    { label: "context", value: group.context ? contextFormat.format(group.context) : "—" },
    ...priceMetrics(group),
  ];
  if (metrics.length < 3) metrics.push({ label: "endpoints", value: String(endpointLabels.length) });
  if (metrics.length < 3) metrics.push({ label: "providers", value: String(group.providers.length) });
  return (
    <article className="overflow-hidden rounded-lg border border-border bg-card text-card-foreground shadow-sm" data-canonical-model>
      <div className="flex items-center justify-between gap-3 border-b border-border bg-muted/30 px-4 py-2 font-mono text-xs text-muted-foreground">
        <span className="inline-flex min-w-0 items-center gap-2">
          <Terminal size={12} aria-hidden="true" />
          <span className="overflow-hidden text-ellipsis whitespace-nowrap">{modelId}</span>
        </span>
        <StatusReadout status={status} />
      </div>
      <div className="grid gap-4 p-4 xl:grid-cols-5 xl:items-center xl:gap-5">
        <div className="flex min-w-0 items-start gap-3 xl:col-span-2">
          <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-md border border-border bg-muted font-mono text-sm font-medium text-primary">
            {representative.mark || representative.name.match(/[a-z0-9]/i)?.[0]?.toLowerCase() || "·"}
          </span>
          <div className="min-w-0">
            <h3 className="text-lg font-semibold tracking-tight">
              <a className={cn(focusRing, "rounded-sm text-foreground underline-offset-4 hover:underline")} href={representative.detailHref}>{group.name}</a>
            </h3>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              {providerText} · {representative.privacyLabel}
              {endpointLabels.length > 0 && <> · {endpointLabels.slice(0, 3).join(" · ")}{endpointLabels.length > 3 ? ` +${endpointLabels.length - 3}` : ""}</>}
            </p>
          </div>
        </div>
        <dl className="grid grid-cols-3 divide-x divide-border overflow-hidden rounded-md border border-border bg-muted/30 xl:col-span-2">
          {metrics.map((metric) => (
            <div className="grid min-w-0 gap-0.5 px-3 py-2" key={metric.label}>
              <dt className="font-mono text-xs text-muted-foreground">{metric.label}</dt>
              <dd className="overflow-hidden font-mono text-sm font-medium text-ellipsis whitespace-nowrap text-foreground tabular-nums">{metric.value}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 xl:justify-end">
          {chatRoute?.chatHref && (
            <a href={chatRoute.chatHref} className={actionLink}>
              open in chat <ArrowUpRight size={12} aria-hidden="true" />
            </a>
          )}
          <CopyInline value={modelId} label={`Copy ID for ${group.name}`} />
        </div>
      </div>
      <details className="group border-t border-border">
        <summary className={cn(focusRing, "flex min-h-11 cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-4 py-2 font-mono text-xs font-medium hover:bg-muted/50 [&::-webkit-details-marker]:hidden")}>
          <span>compare provider routes</span>
          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
            {group.entries.length} {group.entries.length === 1 ? "entry" : "entries"} · {routeText}
            <ChevronDown className="transition-transform group-open:rotate-180" size={13} aria-hidden="true" />
          </span>
        </summary>
        <div className="grid gap-3 border-t border-border bg-muted/20 p-3 sm:p-4">
          {group.entries.map((entry) => (
            <ProviderEntry key={entry.key} entry={entry} status={entryStatus(entry, statuses)} />
          ))}
        </div>
      </details>
    </article>
  );
}

export function CatalogCards({
  groups,
  filterSignature,
  statuses,
}: {
  groups: readonly CanonicalModel<CatalogDisplayEntry>[];
  filterSignature: string;
  statuses?: ReadonlyMap<string, CatalogStatus>;
}) {
  const [paging, setPaging] = useState({ signature: "", page: 1 });
  const pageCount = Math.max(1, Math.ceil(groups.length / pageSize));
  const requestedPage = paging.signature === filterSignature ? paging.page : 1;
  const page = Math.min(requestedPage, pageCount);
  const start = (page - 1) * pageSize;
  const visible = groups.slice(start, start + pageSize);
  const choose = (next: number) => setPaging({ signature: filterSignature, page: next });
  return (
    <div className="grid gap-4" id="model-rates">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-mono text-xs text-muted-foreground" role="status">
          {groups.length === 0
            ? "no models match your filters"
            : `${groups.length} ${groups.length === 1 ? "model" : "models"} · showing ${start + 1}–${start + visible.length}`}
        </p>
        <Pagination page={page} pageCount={pageCount} choose={choose} />
      </div>
      {visible.length > 0 && (
        <div className="grid gap-4">
          {visible.map((group) => (
            <ModelCard key={group.key} group={group} statuses={statuses} />
          ))}
        </div>
      )}
      {visible.length > 0 && (
        <div className="flex justify-end">
          <Pagination page={page} pageCount={pageCount} choose={choose} />
        </div>
      )}
    </div>
  );
}
