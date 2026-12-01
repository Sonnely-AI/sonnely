// spec/app/models.md, "Story: Filter the catalog"; spec/app/console/catalog.md, "Story: Browse the catalog"
import { CopyButton } from "../../../components/CopyButton.tsx";
import { Button, cn, focusRing } from "@repo/ui";
import { ArrowUpRight, ChevronDown } from "lucide-react";
import { useId, useState } from "react";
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

const actionTarget = "min-h-11 md:min-h-8 md:pointer-coarse:min-h-11";
const actionLink = cn(
  focusRing,
  actionTarget,
  "inline-flex items-center gap-1 rounded-sm font-mono text-xs font-medium whitespace-nowrap text-primary underline-offset-4 hover:underline",
);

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
  label,
  page,
  pageCount,
  choose,
}: {
  label: string;
  page: number;
  pageCount: number;
  choose: (page: number) => void;
}) {
  if (pageCount < 2) return null;
  return (
    <nav className="flex flex-wrap items-center gap-1 font-mono text-xs" aria-label={label}>
      <Button type="button" variant="outline" size="sm" className={cn(actionTarget, "px-2")} disabled={page === 1} onClick={() => choose(page - 1)}>
        ← prev
      </Button>
      <span className="px-0.5 text-muted-foreground" data-catalog-page>
        page {page} / {pageCount}
      </span>
      <Button type="button" variant="outline" size="sm" className={cn(actionTarget, "px-2")} disabled={page === pageCount} onClick={() => choose(page + 1)}>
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
    <section className="grid min-w-0 gap-2 rounded-md border border-border bg-card p-2.5" data-provider-entry>
      <header className="flex min-w-0 flex-wrap items-start justify-between gap-2">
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
            <li className="grid gap-1.5 py-1.5 lg:grid-cols-5 lg:items-center" key={route.endpoint + "/" + route.modelId}>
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
              <ul className="flex list-none flex-wrap gap-x-3 gap-y-1 font-mono text-xs text-muted-foreground lg:col-span-2" role="list">
                {route.rates.map((rate) => (
                  <li key={rate.kind}>
                    <strong className="font-medium text-foreground tabular-nums">{rate.text}</strong> {rate.label}
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap items-center gap-x-2 lg:justify-end">
                {route.chatHref && (
                  <a href={route.chatHref} className={actionLink}>
                    open in chat <ArrowUpRight size={12} aria-hidden="true" />
                  </a>
                )}
                <CopyButton text="copy id" className={cn(actionTarget, "px-2 font-mono text-xs text-muted-foreground lowercase [&_svg]:size-3")} value={route.modelId} label={`Copy ID for ${entry.name} on ${entry.providerName}`} />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 border-t border-border pt-2">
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
      <div className="grid min-w-0 gap-1.5 px-2.5 py-2 sm:px-3 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto] xl:items-center xl:gap-3">
        <div className="flex min-w-0 items-start gap-2">
          <span aria-hidden="true" className="grid size-6 shrink-0 place-items-center rounded-control border border-border bg-muted font-mono text-xs font-medium text-primary">
            {representative.mark || representative.name.match(/[a-z0-9]/i)?.[0]?.toLowerCase() || "·"}
          </span>
          <div className="min-w-0">
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
              <h3 className="min-w-0 wrap-anywhere text-base font-semibold leading-tight tracking-tight">
                <a className={cn(focusRing, "rounded-sm text-foreground underline-offset-4 hover:underline")} href={representative.detailHref}>{group.name}</a>
              </h3>
              <StatusReadout status={status} />
            </div>
            <code className="block truncate font-mono text-xs text-muted-foreground" title={modelId}>{modelId}</code>
            <p className="text-xs text-muted-foreground">
              {providerText} · {representative.privacyLabel}
              {endpointLabels.length > 0 && <> · {endpointLabels.slice(0, 3).join(" · ")}{endpointLabels.length > 3 ? ` +${endpointLabels.length - 3}` : ""}</>}
            </p>
          </div>
        </div>
        <dl className="grid grid-cols-3 divide-x divide-border overflow-hidden rounded-md border border-border bg-muted/30">
          {metrics.map((metric) => (
            <div className="grid min-w-0 gap-0.5 px-2 py-1" key={metric.label}>
              <dt className="font-mono text-xs text-muted-foreground">{metric.label}</dt>
              <dd className="overflow-hidden font-mono text-sm font-medium text-ellipsis whitespace-nowrap text-foreground tabular-nums">{metric.value}</dd>
            </div>
          ))}
        </dl>
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 xl:justify-end">
          {chatRoute?.chatHref && (
            <a href={chatRoute.chatHref} className={actionLink}>
              open in chat <ArrowUpRight size={12} aria-hidden="true" />
            </a>
          )}
          <CopyButton text="copy id" className={cn(actionTarget, "px-2 font-mono text-xs text-muted-foreground lowercase [&_svg]:size-3")} value={modelId} label={`Copy ID for ${group.name}`} />
        </div>
      </div>
      <details className="group border-t border-border">
        <summary className={cn(focusRing, actionTarget, "flex cursor-pointer list-none flex-wrap items-center justify-between gap-x-2 gap-y-0.5 px-2.5 py-1 font-mono text-xs font-medium hover:bg-muted/50 sm:px-3 [&::-webkit-details-marker]:hidden")}>
          <span>compare provider routes</span>
          <span className="inline-flex items-center gap-1.5 text-muted-foreground">
            {group.entries.length} {group.entries.length === 1 ? "entry" : "entries"} · {routeText}
            <ChevronDown className="transition-transform group-open:rotate-180" size={13} aria-hidden="true" />
          </span>
        </summary>
        <div className="grid gap-2 border-t border-border bg-muted/20 p-2.5">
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
  const headingId = useId();
  const [paging, setPaging] = useState({ signature: "", page: 1 });
  const pageCount = Math.max(1, Math.ceil(groups.length / pageSize));
  const requestedPage = paging.signature === filterSignature ? paging.page : 1;
  const page = Math.min(requestedPage, pageCount);
  const start = (page - 1) * pageSize;
  const visible = groups.slice(start, start + pageSize);
  const choose = (next: number) => setPaging({ signature: filterSignature, page: next });
  return (
    <section className="grid min-w-0 gap-2.5" id="model-rates" aria-labelledby={headingId}>
      <h2 id={headingId} className="sr-only">Model results</h2>
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <p className="font-mono text-xs text-muted-foreground" role="status">
          {groups.length === 0 ? "no models match your filters" : (
            <>
              {groups.length} {groups.length === 1 ? "model" : "models"}
              <span className="max-sm:sr-only"> · showing {start + 1}–{start + visible.length}</span>
            </>
          )}
        </p>
        <Pagination label="Catalog pages above results" page={page} pageCount={pageCount} choose={choose} />
      </div>
      {visible.length > 0 && (
        <div className="grid min-w-0 gap-2">
          {visible.map((group) => (
            <ModelCard key={group.key} group={group} statuses={statuses} />
          ))}
        </div>
      )}
      {pageCount > 1 && (
        <div className="flex justify-end">
          <Pagination label="Catalog pages below results" page={page} pageCount={pageCount} choose={choose} />
        </div>
      )}
    </section>
  );
}
