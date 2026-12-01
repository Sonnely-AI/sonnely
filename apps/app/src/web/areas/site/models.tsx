// spec/app/models.md, "Story: Filter the catalog"
import { Button, cn, focusRing } from "@repo/ui";
import { ArrowDown, ArrowRight, ArrowUpRight } from "lucide-react";
import { useMachine } from "../../../../gen/app__models.react.ts";
import {
  catalog,
  initial,
  type CatalogEntry,
  type ProviderId,
  type Sort,
} from "../../../../gen/app__models.ts";
import { canonicalGroups, endpointIds, liveStatuses, useLiveAvailability } from "./catalog-data.ts";
import { CatalogControls } from "./CatalogControls.tsx";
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
const providers = Object.keys(providerNames) as ProviderId[];
const providerChoices = [["", "All providers"], ...providers.map((id) => [id, providerNames[id]] as const)] as const;
const workloadChoices = [["", "All workloads"], ...endpointIds.map((id) => [id, workloadNames[id]] as const)] as const;
const sortChoices = [
  ["AvailableFirst", "Available first"],
  ["ByName", "Model name"],
  ["ByInputRate", "Lowest input token rate"],
  ["ByOutputRate", "Lowest output token rate"],
] as const satisfies readonly (readonly [Sort, string])[];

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
  const filter = state ?? initial;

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
      <CatalogControls
        inventory={inventory}
        routedCount={routableCount}
        inventoryCount={inventoryCount}
        chooseInventory={(next) => void send({ type: "chooseAvailability", availability: next ? "CatalogOnly" : "Available" })}
        query={filter.query}
        search={(value) => void send({ type: "search", query: value })}
        filters={[
          { id: "provider", label: "Provider", value: chosenProvider ?? "", options: providerChoices },
          { id: "workload", label: "Workload", value: chosenEndpoint ?? "", options: workloadChoices },
          { id: "sort", label: "Sort models", value: filter.sort, options: sortChoices },
        ]}
        onFilterChange={(id, value) => {
          switch (id) {
            case "provider": {
              const provider = providers.find((key) => key === value);
              void send({ type: "chooseProvider", provider: provider ? { tag: "Only", provider } : { tag: "EveryProvider" } });
              break;
            }
            case "workload": {
              const endpoint = endpointIds.find((key) => key === value);
              void send({ type: "chooseWorkload", workload: endpoint ? { tag: "OnEndpoint", endpoint } : { tag: "EveryWorkload" } });
              break;
            }
            case "sort": {
              const choice = sortChoices.find(([key]) => key === value);
              if (choice) void send({ type: "chooseSort", sort: choice[0] });
              break;
            }
          }
        }}
      />
      <CatalogCards groups={displayed} filterSignature={filterSignature} statuses={statuses} />
      <aside className="border-t border-border pt-2 text-xs text-muted-foreground">
        Rates shown are the final Sonnely rates.{" "}
        <a className="text-primary hover:underline" href="#pricing">How billing works</a>
        {" · "}
        <a className="text-primary hover:underline" href={apiBasePath + "/provider-models"}>Catalog JSON</a>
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
  return (
    <div className={`${siteContainer} pb-14 pt-5 md:pb-20 md:pt-7`}>
      <section className="grid min-w-0 gap-3" id="available-models" aria-labelledby="model-comparison-title">
        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div className="min-w-0">
            <h1 className="text-3xl font-570 tracking-section-heading sm:text-4xl" id="model-comparison-title">{title}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{description}</p>
          </div>
          <nav className="flex flex-wrap items-center gap-1.5" aria-label="Model catalog actions">
            <Button asChild size="sm" className="min-h-11 md:min-h-9 pointer-coarse:min-h-11">
              <a href="#estimate">Estimate a request <ArrowDown size={14} aria-hidden="true" /></a>
            </Button>
            <Button asChild size="sm" variant="outline" className="min-h-11 md:min-h-9 pointer-coarse:min-h-11">
              <a href={entry.next}>{entry.action} <ArrowRight size={14} aria-hidden="true" /></a>
            </Button>
            <a className={cn(link, "min-h-11 px-1 md:min-h-9 pointer-coarse:min-h-11")} href="/docs/attestation">
              How routing works <ArrowUpRight size={13} aria-hidden="true" />
            </a>
          </nav>
        </header>
        <ModelCatalog />
      </section>
      <PricingSection />
      <ModelGuide />
      <PlatformLinks compact className="mt-10" />
    </div>
  );
}
