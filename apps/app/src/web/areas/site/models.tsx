// spec/app/models.md, "Story: Filter the catalog"
import { Button, Label, Select, cn, focusRing } from "@repo/ui";
import { useId } from "react";
import { ArrowDown, ArrowRight, ArrowUpRight, Terminal } from "lucide-react";
import { SearchField } from "../../search.tsx";
import { useMachine } from "../../../../gen/app__models.react.ts";
import {
  catalog,
  type Availability,
  type CatalogEntry,
  type CatalogFilter,
  type Event,
  type Endpoint,
  type ProviderId,
  type Sort,
} from "../../../../gen/app__models.ts";
import { canonicalGroups, endpointIds, liveStatuses, useLiveAvailability } from "./catalog-data.ts";
import {
  apiBasePath,
  featuredTypes,
  featuredUpstreamIds,
  limits,
  providerNames,
  upstreamCoversEndpoint,
  workloadGuide,
  workloadNames,
} from "./data.ts";
import { catalogRuntime } from "./filter.ts";
import { entryActions, pages } from "./content.ts";
import { PlatformLinks } from "./products.tsx";
import { PricingSection } from "./pricing.tsx";
import type { CanonicalModel } from "./catalog-groups.ts";
import {
  CatalogCards,
  type CatalogDisplayEntry,
  type CatalogRateKind,
  type CatalogStatus,
} from "./CatalogCards.tsx";
import { siteContainer } from "./ui.ts";

const link = cn(focusRing, "inline-flex items-center gap-1 rounded-sm text-sm font-medium text-primary underline-offset-4 hover:underline");
const eyebrow = "font-mono text-xs font-semibold uppercase tracking-widest text-primary";
const filterLabelClass = "grid gap-1.5 text-xs font-medium text-muted-foreground";
const factLabel = "font-mono text-xs uppercase tracking-wide text-muted-foreground";
const factValue = "min-w-0 break-words text-sm font-medium text-foreground";

function CatalogTools({
  filter,
  send,
}: {
  filter: CatalogFilter;
  send: (event: Event) => unknown;
}) {
  const fieldId = useId();
  const providerValue = filter.provider.tag === "Only" ? filter.provider.provider : "";
  const workloadValue = filter.workload.tag === "OnEndpoint" ? filter.workload.endpoint : "";
  return (
    <div className="rounded-lg border border-border bg-card shadow-sm">
      <div className="grid grid-cols-2 gap-3 p-3 sm:p-4 xl:grid-cols-4 xl:items-end">
        <SearchField
          className="col-span-2 self-end xl:col-span-1"
          value={filter.query}
          onChange={(event) => void send({ type: "search", query: event.target.value })}
          placeholder="Find a model"
          aria-label="Find a model"
        />
        <div className={filterLabelClass}>
          <Label htmlFor={fieldId + "-provider"} className="text-inherit">provider</Label>
          <Select
            id={fieldId + "-provider"}
            value={providerValue}
            onChange={(event) =>
              void send({
                type: "chooseProvider",
                provider: event.target.value
                  ? { tag: "Only", provider: event.target.value as ProviderId }
                  : { tag: "EveryProvider" },
              })
            }
          >
            <option value="">All providers</option>
            {(Object.keys(providerNames) as ProviderId[]).map((id) => (
              <option key={id} value={id}>
                {providerNames[id]}
              </option>
            ))}
          </Select>
        </div>
        <div className={filterLabelClass}>
          <Label htmlFor={fieldId + "-workload"} className="text-inherit">workload</Label>
          <Select
            id={fieldId + "-workload"}
            value={workloadValue}
            onChange={(event) =>
              void send({
                type: "chooseWorkload",
                workload: event.target.value
                  ? { tag: "OnEndpoint", endpoint: event.target.value as Endpoint }
                  : { tag: "EveryWorkload" },
              })
            }
          >
            <option value="">All workloads</option>
            {endpointIds.map((id) => (
              <option key={id} value={id}>
                {workloadNames[id]}
              </option>
            ))}
          </Select>
        </div>
        <div className={filterLabelClass}>
          <Label htmlFor={fieldId + "-sort"} className="text-inherit">sort models</Label>
          <Select
            id={fieldId + "-sort"}
            value={filter.sort}
            onChange={(event) =>
              void send({ type: "chooseSort", sort: event.target.value as Sort })
            }
          >
            <option value="AvailableFirst">Available first</option>
            <option value="ByName">Model name</option>
            <option value="ByInputRate">Lowest input token rate</option>
            <option value="ByOutputRate">Lowest output token rate</option>
          </Select>
        </div>
      </div>
    </div>
  );
}

function bestDisplayRate(group: CanonicalModel<CatalogDisplayEntry>, kind: CatalogRateKind) {
  let best = Infinity;
  for (const entry of group.entries) {
    for (const route of entry.routes) {
      for (const rate of route.rates) {
        if (rate.kind === kind) best = Math.min(best, rate.value);
      }
    }
  }
  return best;
}

function matchesQuery(group: CanonicalModel<CatalogDisplayEntry>, query: readonly string[]) {
  if (!query.length) return true;
  const searchable = [
    group.searchText,
    ...group.entries.flatMap((entry) => [
      entry.providerName,
      entry.privacyLabel,
      entry.workloadLabel,
      ...entry.routes.flatMap((route) => [route.endpointLabel, route.endpointPath]),
    ]),
  ]
    .join(" ")
    .toLowerCase();
  return query.every((term) => searchable.includes(term));
}

function statusRank(status: CatalogStatus) {
  if (status.tone === "ok") return 0;
  if (status.tone === "info") return 1;
  if (status.tone === "warn") return 2;
  return 3;
}

/**
 * @model spec/app/models.md
 * @design packages/design-system/design.md#layout-and-effects
 */
export function ModelCatalog() {
  const { state, send } = useMachine(catalogRuntime);
  const live = useLiveAvailability();
  const filter = state ?? {
    query: "",
    provider: { tag: "EveryProvider" } as const,
    workload: { tag: "EveryWorkload" } as const,
    availability: "AnyAvailability" as Availability,
    sort: "AvailableFirst" as Sort,
  };

  const statuses = liveStatuses(live);
  const chosenProvider = filter.provider.tag === "Only" ? filter.provider.provider : undefined;
  const chosenEndpoint =
    filter.workload.tag === "OnEndpoint" ? filter.workload.endpoint : undefined;
  const query = filter.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const inventory = filter.availability === "CatalogOnly";

  const displayed = canonicalGroups.filter((group) => {
    if (inventory !== group.catalogOnly) return false;
    if (chosenProvider && !group.entries.some((entry) => entry.provider === chosenProvider)) return false;
    if (
      chosenEndpoint !== undefined &&
      !group.entries.some(
        (entry) =>
          entry.routes.some((route) => route.endpoint === chosenEndpoint) ||
          (entry.routes.length === 0 && upstreamCoversEndpoint(entry.workload, chosenEndpoint)),
      )
    )
      return false;
    return matchesQuery(group, query);
  });

  if (filter.sort === "ByInputRate" || filter.sort === "ByOutputRate") {
    const unit: CatalogRateKind = filter.sort === "ByInputRate" ? "input" : "output";
    displayed.sort((a, b) => bestDisplayRate(a, unit) - bestDisplayRate(b, unit));
  } else if (filter.sort === "ByName") {
    displayed.sort((a, b) => a.name.localeCompare(b.name));
  } else {
    const rank = (group: CanonicalModel<CatalogDisplayEntry>) =>
      Math.min(...group.entries.map((entry) => statusRank(statuses.get(entry.key) ?? entry.status)));
    displayed.sort((a, b) => rank(a) - rank(b));
  }

  const routableCount = canonicalGroups.filter((group) => !group.catalogOnly).length;
  const inventoryCount = canonicalGroups.length - routableCount;
  const providerValue = filter.provider.tag === "Only" ? filter.provider.provider : "every";
  const workloadValue = filter.workload.tag === "OnEndpoint" ? filter.workload.endpoint : "every";
  const filterSignature = [filter.query, providerValue, workloadValue, filter.availability, filter.sort].join("|");

  return (
    <>
      <div className="mb-3 flex flex-wrap gap-2" aria-label="Catalog inventory">
        <Button
          type="button"
          size="sm"
          variant={inventory ? "outline" : "primary"}
          aria-pressed={!inventory}
          data-active={!inventory || undefined}
          onClick={() => void send({ type: "chooseAvailability", availability: "Available" })}
        >
          on sonnely <b className="tabular-nums">{routableCount}</b>
        </Button>
        <Button
          type="button"
          size="sm"
          variant={inventory ? "primary" : "outline"}
          aria-pressed={inventory}
          data-active={inventory || undefined}
          onClick={() => void send({ type: "chooseAvailability", availability: "CatalogOnly" })}
        >
          provider inventory <b className="tabular-nums">{inventoryCount}</b>
        </Button>
      </div>
      <CatalogTools filter={filter} send={send} />
      <div className="mt-4">
        <CatalogCards groups={displayed} filterSignature={filterSignature} statuses={statuses} />
      </div>
      <aside className="mt-4 border-t border-border pt-3 font-mono text-xs text-muted-foreground">
        rates shown are the final sonnely rates ·{" "}
        <a className="text-primary hover:underline" href="#pricing">how billing works</a>
        {" · "}
        <a className="text-primary hover:underline" href={apiBasePath + "/provider-models"}>catalog json</a>
      </aside>
    </>
  );
}


function ModelGuide() {
  const entries = featuredUpstreamIds
    .map((id) => catalog.find((entry) => entry.provider === "NearAI" && entry.upstreamId === id))
    .filter((entry): entry is CatalogEntry => entry !== undefined);
  return (
    <section className="mt-16 grid gap-6 lg:grid-cols-3 lg:gap-10" aria-labelledby="compare-models-heading">
      <div className="self-start">
        <p className={eyebrow}>workload notes</p>
        <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl" id="compare-models-heading">Choose by workload.</h2>
      </div>
      <dl className="divide-y divide-border border-y border-border lg:col-span-2">
        {entries.map((model) => {
          const type = featuredTypes[model.upstreamId]?.type as keyof typeof workloadGuide | undefined;
          return (
            <div className="grid gap-1 py-4 sm:grid-cols-3 sm:gap-6" key={model.upstreamId}>
              <dt className="font-mono text-sm font-medium text-foreground">{model.name}</dt>
              <dd className="text-sm leading-relaxed text-muted-foreground sm:col-span-2">{type ? workloadGuide[type] : model.summary}</dd>
            </div>
          );
        })}
        <div className="grid gap-1 py-4 sm:grid-cols-3 sm:gap-6">
          <dt className="font-mono text-sm font-medium text-foreground">request limits</dt>
          <dd className="text-sm leading-relaxed text-muted-foreground sm:col-span-2">
            The context window describes the underlying model. Sonnely currently accepts up to{" "}
            {limits.bodyBytes.toLocaleString("en-US")} bytes per request and returns up to{" "}
            {limits.maxOutputTokens.toLocaleString("en-US")} output tokens.{" "}
            <a className={cn(link, "font-mono text-xs whitespace-nowrap")} href="/docs/api#request-limits">
              See request limits <ArrowUpRight size={12} aria-hidden="true" />
            </a>
          </dd>
        </div>
      </dl>
    </section>
  );
}

export function ModelsPage() {
  const [title, description] = pages.models;
  const entry = entryActions.models;
  const sonnelyModels = canonicalGroups.filter((group) => !group.catalogOnly).length;
  const inventoryModels = canonicalGroups.length - sonnelyModels;
  return (
    <div className={`${siteContainer} pb-16 pt-8 md:pb-24 md:pt-10`}>
      <header className="grid items-end gap-8 lg:grid-cols-3 lg:gap-12">
        <div className="grid min-w-0 justify-items-start gap-4 lg:col-span-2">
          <p className={eyebrow}>provider routes · final rates</p>
          <h1 className="max-w-sm break-words text-5xl leading-[1.12] font-570 tracking-section-heading sm:text-6xl xl:max-w-xl xl:text-8xl">
            {title}
            <span className="text-primary">.</span>
          </h1>
          <p className="max-w-prose leading-relaxed text-muted-foreground sm:text-lg">{description}</p>
          <nav className="flex flex-wrap items-center gap-2" aria-label="Model catalog actions">
            <Button asChild size="lg">
              <a href={entry.section}>
                {entry.label} <ArrowDown size={15} aria-hidden="true" />
              </a>
            </Button>
            <Button asChild size="lg" variant="outline">
              <a href="#estimate">
                Estimate a request <ArrowDown size={15} aria-hidden="true" />
              </a>
            </Button>
            <Button asChild size="lg" variant="outline">
              <a href={entry.next}>
                {entry.action} <ArrowRight size={15} aria-hidden="true" />
              </a>
            </Button>
          </nav>
        </div>
        <aside className="w-full max-w-lg overflow-hidden rounded-lg border border-border bg-card lg:max-w-none" aria-label="Model catalog at a glance">
          <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/30 px-4 py-2 font-mono text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-2">
              <Terminal size={12} aria-hidden="true" />
              <span>~/models</span>
            </span>
            <span>provider snapshot</span>
          </div>
          <dl className="grid gap-4 p-4 sm:grid-cols-2">
            <div className="grid min-w-0 gap-1">
              <dt className={factLabel}>on sonnely</dt>
              <dd className="font-mono text-3xl font-medium tracking-tight tabular-nums">{sonnelyModels}</dd>
            </div>
            <div className="grid min-w-0 gap-1">
              <dt className={factLabel}>provider inventory</dt>
              <dd className="font-mono text-3xl font-medium tracking-tight tabular-nums">{inventoryModels}</dd>
            </div>
            <div className="grid min-w-0 gap-1 border-t border-border pt-4 sm:col-span-2">
              <dt className={factLabel}>providers</dt>
              <dd className={factValue}>NEAR AI · Phala · Tinfoil</dd>
            </div>
          </dl>
        </aside>
      </header>
      <section
        className="mt-14"
        id="available-models"
        aria-labelledby="model-comparison-title"
      >
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className={eyebrow}>catalog browser</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl" id="model-comparison-title">Models and rates.</h2>
          </div>
          <a className={link} href="/docs/attestation">
            How routing works <ArrowUpRight size={15} aria-hidden="true" />
          </a>
        </div>
        <ModelCatalog />
      </section>
      <PricingSection />
      <ModelGuide />
      <PlatformLinks compact className="mt-14" />
    </div>
  );
}
