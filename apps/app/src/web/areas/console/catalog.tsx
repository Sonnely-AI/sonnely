// spec/app/console/catalog.md, "Story: Browse the catalog"
import { useState } from "react";
import { Cpu } from "lucide-react";
import type { CatalogModel } from "../../../../gen/app__console__catalog.ts";
import { catalog } from "../../../../gen/app__console__catalog.ts";
import { WorkspaceHeading, formatRate } from "./bits.tsx";
import { groupCatalog, type CanonicalModel } from "../site/catalog-groups.ts";
import { CatalogControls } from "../site/CatalogControls.tsx";
import { modelPlaygroundHref, providerOfSlug } from "../site/data.ts";
import {
  CatalogCards,
  type CatalogDisplayEntry,
  type CatalogRateKind,
} from "../site/CatalogCards.tsx";

const providerNames: Record<string, string> = {
  "near-ai": "NEAR AI",
  phala: "Phala",
  tinfoil: "Tinfoil",
};
const providerIds = ["near-ai", "phala", "tinfoil"] as const;

const workloadNames: Record<string, string> = {
  "chat/completions": "Chat Completions",
  responses: "Responses",
  embeddings: "Embeddings",
  rerank: "Reranking",
  systemone: "System One decisions",
  "images/generations": "Image generation",
  "images/edits": "Image editing",
  "audio/transcriptions": "Audio transcription",
  realtime: "Realtime transcription",
  "audio/translations": "Audio translation",
  "audio/speech": "Speech synthesis",
  "convert/file": "Document conversion",
  redact: "Redaction",
};

const routeLabels: Record<string, string> = {
  "private-tee": "Private TEE",
  "private-3p-tee": "Private 3P TEE",
  incognito: "Incognito",
  unclassified: "Unclassified",
};

const rateLabels = [
  ["input", "input / 1M tokens"],
  ["cache", "cached input / 1M tokens"],
  ["output", "output / 1M tokens"],
  ["request", "per request"],
  ["session", "per session"],
] as const;

const upstreamWorkloads: Record<string, readonly string[]> = {
  text: ["chat/completions"],
  embedding: ["embeddings"],
  reranking: ["rerank"],
  decisions: ["systemone"],
  image: ["images/generations", "images/edits"],
  transcription: ["audio/transcriptions"],
};

function endpointDocs(endpoint: string) {
  if (endpoint === "chat/completions") return "/docs/api#create-a-completion";
  if (["realtime", "audio/translations", "convert/file", "redact", "responses"].includes(endpoint))
    return "/docs/providers#additional-tinfoil-endpoints";
  return "/docs/providers#embeddings-decisions-images-and-audio";
}

function detailHref(model: CatalogModel) {
  return (
    "/models/" +
    model.provider +
    "/" +
    model.upstreamId
      .split("/")
      .map((part) => encodeURIComponent(part))
      .join("/")
  );
}

function upstreamNames(workload: string) {
  return workload
    .split(",")
    .map((item) => item.trim().replace(/^\//, ""))
    .filter(Boolean);
}

function workloadLabel(model: CatalogModel) {
  return upstreamNames(model.workload)
    .map((name) => workloadNames[name] ?? (name === "text" ? "Text" : name))
    .join(", ");
}

function displayEntry(model: CatalogModel): CatalogDisplayEntry {
  const provider = providerOfSlug[model.provider];
  return {
    key: model.provider + "/" + model.upstreamId,
    provider: model.provider,
    upstreamId: model.upstreamId,
    name: model.name,
    workload: model.workload,
    summary: model.summary,
    context: model.context,
    mark: model.mark,
    providerName: providerNames[model.provider] ?? model.provider,
    privacyLabel: routeLabels[model.route] ?? model.route,
    workloadLabel: workloadLabel(model),
    detailHref: detailHref(model),
    status: model.routes.length
      ? { label: "Routed", tone: "info" }
      : { label: "Catalog only", tone: "muted" },
    routes: model.routes.map((route) => ({
      endpoint: route.endpoint,
      endpointLabel: workloadNames[route.endpoint] ?? route.endpoint,
      endpointPath: route.endpoint,
      docsHref: endpointDocs(route.endpoint),
      modelId: route.modelId,
      chatHref: route.endpoint === "chat/completions" && provider ? modelPlaygroundHref(route.modelId, provider) : undefined,
      rates: rateLabels.flatMap(([key, label]) =>
        route[key] < 0
          ? []
          : [{ kind: key, label, value: route[key], text: formatRate(route[key]) }],
      ),
    })),
  };
}

const catalogEntries = catalog.map(displayEntry);
const canonicalGroups = groupCatalog(catalogEntries);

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

/**
 * @design packages/design-system/design.md#layout-and-effects
 */
export function CatalogSection() {
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState("default");
  const [provider, setProvider] = useState("all");
  const [workload, setWorkload] = useState("all");
  const [availability, setAvailability] = useState("available");
  const query = filter.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const inventory = availability === "catalog";
  const displayed = canonicalGroups.filter((group) => {
    if (inventory !== group.catalogOnly) return false;
    if (provider !== "all" && !group.entries.some((entry) => entry.provider === provider)) return false;
    if (
      workload !== "all" &&
      !group.entries.some(
        (entry) =>
          entry.routes.some((route) => route.endpoint === workload) ||
          (entry.routes.length === 0 &&
            upstreamNames(entry.workload).some(
              (name) => name === workload || upstreamWorkloads[name]?.some((endpoint) => endpoint === workload),
            )),
      )
    )
      return false;
    return matchesQuery(group, query);
  });

  if (sort === "input" || sort === "output") {
    displayed.sort((a, b) => bestDisplayRate(a, sort) - bestDisplayRate(b, sort));
  } else if (sort === "name") {
    displayed.sort((a, b) => a.name.localeCompare(b.name));
  }

  const routableCount = canonicalGroups.filter((group) => !group.catalogOnly).length;
  const inventoryCount = canonicalGroups.length - routableCount;
  const filterSignature = [filter, sort, provider, workload, availability].join("|");
  const filterSetters = { provider: setProvider, workload: setWorkload, sort: setSort };
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <WorkspaceHeading icon={Cpu} title="Models" description="Browse the providers' models, their routes and their Sonnely rates." />
      <CatalogControls
        inventory={inventory}
        routedCount={routableCount}
        inventoryCount={inventoryCount}
        chooseInventory={(next) => setAvailability(next ? "catalog" : "available")}
        query={filter}
        search={setFilter}
        filters={[
          { id: "provider", label: "Provider", value: provider, options: [["all", "All providers"], ...providerIds.map((id) => [id, providerNames[id]] as const)] },
          { id: "workload", label: "Workload", value: workload, options: [["all", "All workloads"], ...Object.entries(workloadNames)] },
          { id: "sort", label: "Sort models", value: sort, options: [
            ["default", "Catalog order"], ["name", "Model name"], ["input", "Lowest input token rate"], ["output", "Lowest output token rate"],
          ] },
        ]}
        onFilterChange={(id, value) => filterSetters[id](value)}
      />
      <CatalogCards groups={displayed} filterSignature={filterSignature} />
      <aside className="border-t border-border pt-2 text-xs text-muted-foreground">
        Rates shown are the final Sonnely rates.{" "}
        <a className="text-primary hover:underline" href="/models#pricing">How billing works</a>
        {" · "}
        <a className="text-primary hover:underline" href="/api/console/catalog">Catalog JSON</a>
      </aside>
    </div>
  );
}
