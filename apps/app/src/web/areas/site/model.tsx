// spec/app/models.md, "Story: Filter the catalog"; spec/app/nav.md, "Story: Move around"
import { CopyButton } from "../../../components/CopyButton.tsx";
import { Button, Card, cn, focusRing } from "@repo/ui";
import { NotFound } from "./notfound.tsx";
import { ArrowLeft, ArrowUpRight, ChevronDown, Terminal } from "lucide-react";
import { catalog } from "../../../../gen/app__models.ts";
import type { CatalogEntry, RateUnit, Route } from "../../../../gen/app__models.ts";
import { HighlightedCode } from "../../syntax.tsx";
import {
  contextFormat,
  endpointDocs,
  endpointPaths,
  formatRate,
  modelDetailHref,
  modelPlaygroundHref,
  privacyDescriptions,
  providerNames,
  providerOfSlug,
  providerSources,
  rateLabels,
  routeLabels,
  routeRates,
  workloadNames,
} from "./data.ts";
import { modelApiExample } from "./content.ts";
import { cleanModelName, groupCatalog } from "./catalog-groups.ts";
import { availabilityStatus, liveChatRoute, routeServed, useLiveAvailability, type LiveAvailability } from "./catalog-data.ts";
import { siteContainer } from "./ui.ts";

const canonicalGroups = groupCatalog(catalog);

const link = cn(focusRing, "inline-flex items-center gap-1 rounded-sm text-sm font-medium text-primary underline-offset-4 hover:underline");
const eyebrow = "font-mono text-xs font-semibold uppercase tracking-widest text-primary";
const subheading = "text-3xl font-semibold leading-tight tracking-tight sm:text-4xl";
const factLabel = "font-mono text-xs uppercase tracking-wide text-muted-foreground";
const factValue = "min-w-0 break-words text-sm font-medium text-foreground";
const availabilityTone = {
  ok: "text-ok",
  warn: "text-warn",
  info: "text-info",
  muted: "text-muted-foreground",
} as const;

const summaryRateLabels: Record<RateUnit, string> = {
  Input: "in",
  Cached: "cached",
  Output: "out",
  PerRequest: "request",
  PerSession: "session",
};

type Availability = {
  readonly label: string;
  readonly tone: "ok" | "warn" | "info" | "muted";
  readonly body: string;
};

function availabilityFor(entry: CatalogEntry, live: LiveAvailability): Availability {
  if (entry.routes.length === 0) {
    return {
      label: "Provider catalog only",
      tone: "muted",
      body: `${providerNames[entry.provider]} publishes this entry, but Sonnely does not route requests to it. Compare the nearest routable alternatives below before choosing a model.`,
    };
  }
  if (!live.loaded) {
    return {
      label: "Checking availability",
      tone: "info",
      body: "Sonnely is reading the live gateway configuration. Examples below are reference examples until availability is confirmed.",
    };
  }
  if (availabilityStatus(entry, live).tone === "ok") {
    return {
      label: "Available on Sonnely",
      tone: "ok",
      body: "The live gateway lists a configured route for this entry. Available endpoints can be tried with a funded Sonnely API key.",
    };
  }
  return {
    label: "Unavailable",
    tone: "warn",
    body: "The live gateway has no configured route for this entry in this deployment. Examples below are reference examples, not currently runnable requests.",
  };
}

function routeRateList(route: Route) {
  const rates = routeRates(route);
  return rateLabels.flatMap(([key, label]) => {
    const value = rates[key];
    return value === undefined || value < 0 ? [] : [{ key, label, value }];
  });
}

function routePrice(route: Route | undefined) {
  if (!route) return "No Sonnely route";
  const rates = routeRates(route);
  if (rates.Input !== undefined && rates.Output !== undefined) {
    return `${formatRate(rates.Input)} in · ${formatRate(rates.Output)} out`;
  }
  if (rates.PerRequest !== undefined) return formatRate(rates.PerRequest) + " / request";
  if (rates.PerSession !== undefined) return formatRate(rates.PerSession) + " / session";
  if (rates.Input !== undefined) return formatRate(rates.Input) + " input / 1M";
  return "Rate unpublished";
}

function primaryRoute(entry: CatalogEntry) {
  return entry.routes.find((route) => route.endpoint === "ChatCompletions") ?? entry.routes[0];
}

function capabilityStatus(available: boolean | undefined) {
  return available === undefined ? "Unconfirmed" : available ? "Available" : "Unavailable";
}

function EndpointCard({
  entry,
  route,
  open,
  live,
}: {
  entry: CatalogEntry;
  route: Route;
  open: boolean;
  live: LiveAvailability;
}) {
  const { endpoint, modelId } = route;
  const endpointName = workloadNames[endpoint];
  const path = endpointPaths[endpoint];
  const id = path.replaceAll("/", "-");
  const runnable = routeServed(route, entry.provider, live);
  const capabilities = liveChatRoute(modelId, entry.provider, live)?.capabilities;
  const example = modelApiExample(route, entry.provider);
  const rates = routeRateList(route);
  const leadRates = rates.filter((rate) => rate.key !== "Cached").slice(0, 2);
  const exampleTitle = runnable ? example.language + " example" : example.language + " reference example";

  return (
    <article className="overflow-hidden rounded-lg border border-border bg-card" id={id}>
      <details className="group" open={open}>
        <summary className={cn(focusRing, "flex min-h-16 cursor-pointer list-none flex-col items-start justify-between gap-3 border-b border-transparent px-4 py-3 hover:bg-muted/60 group-open:border-border group-open:bg-muted/40 sm:flex-row sm:items-center [&::-webkit-details-marker]:hidden")}>
          <span className="flex min-w-0 items-start gap-2 sm:items-center sm:gap-3">
            <span className="inline-grid min-h-6 shrink-0 place-items-center rounded-md bg-accent px-2 font-mono text-xs font-semibold uppercase text-api-method-foreground">
              {endpoint === "Realtime" ? "WebSocket" : "POST"}
            </span>
            <span className="grid min-w-0 gap-1">
              <strong>{endpointName}</strong>
              <code className="break-words text-xs text-muted-foreground">/{path}</code>
            </span>
          </span>
          <span className="flex w-full items-center justify-between gap-2 text-left font-mono text-xs text-muted-foreground sm:w-auto sm:text-right">
            <span>{leadRates.map((rate) => formatRate(rate.value) + " " + summaryRateLabels[rate.key]).join(" · ")}</span>
            <ChevronDown className="shrink-0 transition-transform group-open:rotate-180" size={16} aria-hidden="true" />
          </span>
        </summary>
        <div className="grid gap-4 p-4 lg:grid-cols-5 lg:gap-6 lg:p-5">
          <div className="grid min-w-0 content-start gap-3 lg:col-span-2">
            <dl className="divide-y divide-border border-y border-border">
              <div className="grid gap-1 py-2 sm:flex sm:justify-between sm:gap-3">
                <dt className="text-sm text-muted-foreground">API model ID</dt>
                <dd className="break-words font-mono text-xs sm:text-right">{modelId}</dd>
              </div>
              {rates.map((rate) => (
                <div className="grid gap-1 py-2 sm:flex sm:justify-between sm:gap-3" key={rate.key}>
                  <dt className="text-sm text-muted-foreground">{rate.label}</dt>
                  <dd className="break-words font-mono text-xs tabular-nums sm:text-right">{formatRate(rate.value)}</dd>
                </div>
              ))}
            </dl>
            {endpoint === "ChatCompletions" && (
              <ul className="flex list-none flex-wrap gap-1" aria-label="Chat capabilities" role="list">
                {[
                  "Streaming",
                  "Completion receipts",
                  `Function calling · ${capabilityStatus(live.loaded && !runnable ? false : capabilities?.tools)}`,
                  `Structured outputs · ${capabilityStatus(live.loaded && !runnable ? false : capabilities?.structured_outputs)}`,
                ].map((capability) => (
                  <li className="rounded-md border border-border px-2 py-1 text-xs text-muted-foreground" key={capability}>{capability}</li>
                ))}
              </ul>
            )}
            <a className={link} href={endpointDocs(endpoint)}>
              Endpoint guide <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </div>
          <div className="min-w-0 rounded-md border border-border bg-background p-3 lg:col-span-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs font-semibold uppercase tracking-wide text-muted-foreground">{exampleTitle}</span>
              <CopyButton value={example.code} label={"Copy example for " + endpointName} text="Copy example" />
            </div>
            {!runnable && (
              <p className="mt-2 text-sm text-warn">
                Route health is unconfirmed; use this as request syntax rather than a currently runnable example.
              </p>
            )}
            {example.note && <p className="mt-2 text-sm text-muted-foreground">{example.note}</p>}
            <pre className={cn(focusRing, "mt-3 max-h-96 overflow-auto border-t border-border pt-3 font-mono text-xs leading-relaxed whitespace-pre")} role="group" tabIndex={0} aria-label={example.language + " request example"}>
              <HighlightedCode source={example.code} language={example.language === "cURL" ? "bash" : "javascript"} />
            </pre>
          </div>
        </div>
      </details>
    </article>
  );
}

function workloadTokens(value: string) {
  return new Set(
    value
      .split(/[,/]+/)
      .map((item) => item.trim().replace(/^\//, "").toLowerCase())
      .filter(Boolean),
  );
}

function nearestRoutable(entry: CatalogEntry) {
  const workloads = workloadTokens(entry.workload);
  const scored = catalog
    .filter((candidate) => candidate !== entry && candidate.routes.length > 0)
    .map((candidate) => {
      const shared = [...workloadTokens(candidate.workload)].filter((token) => workloads.has(token)).length;
      const workloadMatchWeight = 10;
      const exactWorkloadWeight = 3;
      const privacyMatchWeight = 2;
      const score =
        shared * workloadMatchWeight +
        (candidate.workload === entry.workload ? exactWorkloadWeight : 0) +
        (candidate.privacy === entry.privacy ? privacyMatchWeight : 0);
      const contextDistance =
        entry.context && candidate.context ? Math.abs(candidate.context - entry.context) : Number.MAX_SAFE_INTEGER;
      return { candidate, score, contextDistance };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || a.contextDistance - b.contextDistance);
  const rows = scored.length
    ? scored.map(({ candidate }) => candidate)
    : catalog.filter((candidate) => candidate.routes.length > 0);
  return rows.slice(0, 3);
}

function alternatesFor(entry: CatalogEntry) {
  const group = canonicalGroups.find((candidate) => candidate.entries.includes(entry));
  const otherProviders = (group?.entries ?? []).filter(
    (candidate) => candidate !== entry && candidate.provider !== entry.provider,
  );
  if (entry.routes.length) {
    return { title: "Other provider routes", rows: otherProviders.slice(0, 4) };
  }
  const direct = otherProviders.filter((candidate) => candidate.routes.length > 0);
  return {
    title: "Nearest routable alternatives",
    rows: (direct.length ? direct : nearestRoutable(entry)).slice(0, 3),
  };
}

function AlternateCard({ entry }: { entry: CatalogEntry }) {
  const route = primaryRoute(entry);
  return (
    <Card asChild className={cn(focusRing, "group grid min-h-32 min-w-0 content-start gap-2 p-4 shadow-none transition-colors hover:border-primary/50 hover:bg-accent/30")}>
      <a href={modelDetailHref(entry)}>
        <span className="flex items-start justify-between gap-3 text-sm leading-snug text-foreground">
          <strong>{cleanModelName(entry.name)}</strong>
          <ArrowUpRight size={15} className="shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
        </span>
        <span className="text-sm text-muted-foreground">
          {providerNames[entry.provider]} · {entry.context ? contextFormat.format(entry.context) + " tokens" : "context unpublished"}
        </span>
        <span className="mt-1 font-mono text-sm font-medium tabular-nums text-foreground">{routePrice(route)}</span>
        <span className="text-xs text-muted-foreground">{routeLabels[entry.privacy]}</span>
      </a>
    </Card>
  );
}

export function ModelPage({ provider, model }: { provider: string; model: string }) {
  const providerId = providerOfSlug[provider];
  const entry = catalog.find(
    (row) => row.provider === providerId && row.upstreamId === model,
  );
  const live = useLiveAvailability();
  if (!entry) return <NotFound />;
  const availability = availabilityFor(entry, live);
  const providerName = providerNames[entry.provider];
  const chat = entry.routes.find((route) => route.endpoint === "ChatCompletions");
  const alternates = alternatesFor(entry);
  const endpointCount = entry.routes.length;
  const description = entry.summary || (endpointCount
    ? `${providerName} routes, rates and request examples.`
    : `${providerName} catalog entry with no routed Sonnely endpoint.`);

  return (
    <div className={`${siteContainer} pt-8 pb-16 md:pt-10 md:pb-24`}>
      <nav className="mb-6 flex flex-wrap items-center justify-between gap-3 md:mb-9" aria-label="Model navigation">
        <a href="/models" className={link}>
          <ArrowLeft size={14} aria-hidden="true" /> Models
        </a>
        <span className={cn("inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 font-mono text-xs", availabilityTone[availability.tone])}>
          <span className="size-1.5 rounded-full bg-current" aria-hidden="true" /> {availability.label}
        </span>
      </nav>

      <header className="mb-8 grid items-end gap-8 lg:grid-cols-3 lg:gap-12">
        <div className="grid min-w-0 justify-items-start gap-4 lg:col-span-2">
          <p className={eyebrow}>{providerName} · {routeLabels[entry.privacy]}</p>
          <h1 className="max-w-sm break-words text-5xl leading-[1.12] font-570 tracking-section-heading sm:text-6xl xl:max-w-xl xl:text-8xl">{entry.name}</h1>
          <p className="max-w-prose leading-relaxed text-muted-foreground sm:text-lg">{description}</p>
          <div className="flex max-w-full flex-wrap items-center gap-2">
            <code className="max-w-full break-words rounded-md border border-border bg-card px-2 py-1 font-mono text-xs text-muted-foreground">{entry.upstreamId}</code>
            <CopyButton value={entry.upstreamId} label={"Copy model ID " + entry.upstreamId} text="Copy ID" />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {chat && (
              <Button asChild size="lg">
                <a href={modelPlaygroundHref(chat.modelId, entry.provider)}>
                  Open in Playground <ArrowUpRight size={15} aria-hidden="true" />
                </a>
              </Button>
            )}
            <Button asChild size="lg" variant={chat ? "outline" : "primary"}>
              <a href="/models">Compare models <ArrowUpRight size={15} aria-hidden="true" /></a>
            </Button>
          </div>
        </div>
        <aside className="w-full max-w-lg overflow-hidden rounded-lg border border-border bg-card lg:max-w-none" aria-label="Model facts">
          <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/30 px-4 py-2 font-mono text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-2">
              <Terminal size={12} aria-hidden="true" />
              <span>~/models/{provider}</span>
            </span>
            <span>{endpointCount ? `${endpointCount} endpoint${endpointCount === 1 ? "" : "s"}` : "no endpoints"}</span>
          </div>
          <dl className="grid gap-4 p-4 sm:grid-cols-2">
            <div className="grid min-w-0 gap-1">
              <dt className={factLabel}>Provider</dt>
              <dd className={factValue}>{providerName}</dd>
            </div>
            <div className="grid min-w-0 gap-1">
              <dt className={factLabel}>Context</dt>
              <dd className={factValue}>{entry.context ? contextFormat.format(entry.context) + " tokens" : "Unpublished"}</dd>
            </div>
            <div className="grid min-w-0 gap-1">
              <dt className={factLabel}>Privacy</dt>
              <dd className={factValue}>{routeLabels[entry.privacy]}</dd>
            </div>
            <div className="grid min-w-0 gap-1">
              <dt className={factLabel}>Sonnely endpoints</dt>
              <dd className={factValue}>{endpointCount || "None"}</dd>
            </div>
          </dl>
        </aside>
      </header>

      <div className="grid gap-4 md:grid-cols-2">
        <Card asChild className="grid content-start gap-2 bg-gradient-to-br from-card to-accent/25 p-4 shadow-none md:p-5">
          <section aria-labelledby="model-availability">
            <span className={eyebrow}>live gateway</span>
            <h2 className="text-xl font-semibold tracking-tight md:text-2xl" id="model-availability">Availability</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">{availability.body}</p>
            <nav className="mt-1 flex flex-wrap gap-x-4 gap-y-1" aria-label="Availability links">
              <a className={link} href="/status">Provider status</a>
              <a className={link} href="/docs/attestation">How routing works</a>
              <a className={link} href="/console/keys">Manage API keys</a>
            </nav>
          </section>
        </Card>
        <Card asChild className="grid content-start gap-2 bg-gradient-to-br from-card to-accent/25 p-4 shadow-none md:p-5">
          <section aria-labelledby="model-privacy">
            <span className={eyebrow}>privacy route</span>
            <h2 className="text-xl font-semibold tracking-tight md:text-2xl" id="model-privacy">{routeLabels[entry.privacy]}</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">{privacyDescriptions[entry.privacy]}</p>
            <nav className="mt-1 flex flex-wrap gap-x-4 gap-y-1" aria-label="Privacy links">
              <a className={link} href="/docs/attestation#data-handling">Sonnely’s gateway boundary</a>
              <a className={link} href={providerSources[entry.provider]}>
                {providerName} catalog <ArrowUpRight size={14} aria-hidden="true" />
              </a>
            </nav>
          </section>
        </Card>
      </div>

      {alternates.rows.length > 0 && (
        <section className="mt-9 space-y-4" aria-labelledby="model-alternates">
          <div className="space-y-1">
            <p className={eyebrow}>compare</p>
            <h2 className={subheading} id="model-alternates">{alternates.title}</h2>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {alternates.rows.map((alternate) => (
              <AlternateCard key={alternate.provider + "/" + alternate.upstreamId} entry={alternate} />
            ))}
          </div>
        </section>
      )}

      {entry.routes.length ? (
        <section className="mt-9 space-y-4" aria-labelledby="endpoint-access">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className={eyebrow}>api access</p>
              <h2 className={subheading} id="endpoint-access">Endpoint access.</h2>
              <p className="mt-2 max-w-prose text-sm leading-relaxed text-muted-foreground">
                API examples use a funded Sonnely API key stored as <code>SONNELY_API_KEY</code>. Rates are in USD.
              </p>
            </div>
            <a className={link} href="/console/keys">Manage API keys</a>
          </div>
          <div className="grid gap-3">
            {entry.routes.map((route, index) => (
              <EndpointCard key={route.endpoint} entry={entry} route={route} open={index === 0} live={live} />
            ))}
          </div>
        </section>
      ) : (
        <Card asChild className="mt-9 block space-y-2 bg-gradient-to-br from-card to-accent/25 p-4 shadow-none md:p-6">
          <section aria-labelledby="catalog-only">
            <p className={eyebrow}>provider inventory</p>
            <h2 className={subheading} id="catalog-only">Provider catalog only.</h2>
            <p className="max-w-prose leading-relaxed text-muted-foreground">
              This entry is visible in the upstream provider inventory, but it has no routed Sonnely endpoint or published Sonnely rate. Use the provider catalog for upstream terms, or choose one of the routable alternatives above.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <a className={link} href={providerSources[entry.provider]}>
                {providerName} model catalog <ArrowUpRight size={14} aria-hidden="true" />
              </a>
              <a className={link} href="/models#available-models">Browse Sonnely models</a>
            </div>
          </section>
        </Card>
      )}
    </div>
  );
}
