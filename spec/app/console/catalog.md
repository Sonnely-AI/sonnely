# Catalog

The models the console lists in its browser and offers in the playground:
the providers' upstream inventories with the Sonnely endpoints each model
is routed on and the marked-up rates the workspace pays. Rates are
micro-USD per million tokens (`input`, `cache`, `output`) or per request or
session (`request`, `session`); a rate of -1 means the route is not billed
that way. The markup is the platform's ten percent.

This module is a contract, not a machine: it holds the catalog rows and the
lookups other console modules use, verified as data.

## Domain

### A route is one endpoint, one routed model id and its rates

The chat route's `modelId` is the id clients send to the gateway.

```quint
type ModelRoute = {
  endpoint: str,
  modelId: str,
  input: int,
  cache: int,
  output: int,
  request: int,
  session: int,
}
```

### A catalog row is a provider model and the routes it is served on

`upstreamId` is the id the provider lists; `route` is its privacy route;
`context` is the context window in tokens (0 when the provider does not
say); `workload` is the provider's workload label; `mark` is the letter the
model's badge shows.

```quint
type CatalogModel = {
  provider: str,
  upstreamId: str,
  name: str,
  route: str,
  context: int,
  workload: str,
  summary: str,
  mark: str,
  routes: List[ModelRoute],
}
```

## Story: Browse the catalog

> As a user, I want to see every model Sonnely can route with its context,
> workload and marked-up rates, so that I can pick one for my workload.

### The catalog lists the providers' models verbatim

The workspace projects the same provider model inventory as the public
[Models](../models.md) catalog. The console keeps its established tags,
workspace badge, and final rates including Sonnely's markup.

```quint
import models as Models from "../models"

pure def providerName(value: Models::ProviderId): str =
  match value {
  | NearAI => "near-ai"
  | Phala => "phala"
  | Tinfoil => "tinfoil"
  }

pure def privacyName(value: Models::PrivacyRoute): str =
  match value {
  | PrivateTee => "private-tee"
  | Private3pTee => "private-3p-tee"
  | Incognito => "incognito"
  | Unclassified => "unclassified"
  }

pure def endpointName(value: Models::Endpoint): str =
  match value {
  | ChatCompletions => "chat/completions"
  | Responses => "responses"
  | Embeddings => "embeddings"
  | Rerank => "rerank"
  | Systemone => "systemone"
  | ImagesGenerations => "images/generations"
  | ImagesEdits => "images/edits"
  | AudioTranscriptions => "audio/transcriptions"
  | AudioTranslations => "audio/translations"
  | AudioSpeech => "audio/speech"
  | ConvertFile => "convert/file"
  | Redact => "redact"
  | Realtime => "realtime"
  | VideoGenerations => "videos/generations"
  }

pure def price(rates: List[Models::Rate], unit: Models::RateUnit): int = {
  val rate = rates.foldl(-1, (found, rateRow) => if (found < 0 and rateRow.unit == unit) rateRow.micros else found)
  if (rate >= 0) Models::markedUp(rate) else -1
}

pure def workspaceRoute(route: Models::Route): ModelRoute =
  {
    endpoint: endpointName(route.endpoint),
    modelId: route.modelId,
    input: price(route.rates, Models::Input),
    cache: price(route.rates, Models::Cached),
    output: price(route.rates, Models::Output),
    request: price(route.rates, Models::PerRequest),
    session: price(route.rates, Models::PerSession),
  }

pure def workspaceModel(model: Models::CatalogEntry): CatalogModel =
  {
    provider: providerName(model.provider),
    upstreamId: model.upstreamId,
    name: model.name,
    route: privacyName(model.privacy),
    context: model.context,
    workload: model.workload,
    summary: model.summary,
    mark: model.workspaceMark,
    routes: model.routes.listMap(route => workspaceRoute(route)),
  }

pure def workspaceModels(models: List[Models::CatalogEntry]): List[CatalogModel] =
  models.listMap(model => workspaceModel(model))

pure val nearA: List[CatalogModel] = workspaceModels(Models::nearA)
pure val nearB: List[CatalogModel] = workspaceModels(Models::nearB)
pure val nearC: List[CatalogModel] = workspaceModels(Models::nearC)
pure val phalaA: List[CatalogModel] = workspaceModels(Models::phalaA)
pure val phalaB: List[CatalogModel] = workspaceModels(Models::phalaB)
pure val tinfoil: List[CatalogModel] = workspaceModels(Models::tinfoil)

pure def joinCatalog(
  a: List[CatalogModel], b: List[CatalogModel], c: List[CatalogModel],
  d: List[CatalogModel], e: List[CatalogModel], f: List[CatalogModel]
): List[CatalogModel] =
  a.concat(b).concat(c).concat(d).concat(e).concat(f)

pure val catalog: List[CatalogModel] =
  joinCatalog(nearA, nearB, nearC, phalaA, phalaB, tinfoil)
```

### Every row names a provider Sonnely routes

```quint
pure val providers = Set("near-ai", "phala", "tinfoil")

pure def providersKnown(xs: List[CatalogModel]): bool =
  xs.every((m) => providers.contains(m.provider))

pure def lawCatalogProvidersAreKnown(at: int): bool =
  providersKnown(nearA) and providersKnown(nearB) and providersKnown(nearC) and
  providersKnown(phalaA) and providersKnown(phalaB) and providersKnown(tinfoil)
```

### Chat routes always price input and output tokens

```quint
pure def chatRoutesPriced(xs: List[CatalogModel]): bool =
  xs.every((m) => m.routes.every((r) =>
    r.endpoint != "chat/completions" or (r.input >= 0 and r.output >= 0)))

pure def lawChatRoutesPriceTokens(at: int): bool =
  chatRoutesPriced(nearA) and chatRoutesPriced(nearB) and chatRoutesPriced(nearC) and
  chatRoutesPriced(phalaA) and chatRoutesPriced(phalaB) and chatRoutesPriced(tinfoil)
```

### Rates are never negative except the -1 "does not apply" mark

A rate is a price in millionths of a dollar, or exactly `-1` where the
unit does not apply to the route — no other negative appears.

```quint
pure def ratesWhole(xs: List[CatalogModel]): bool =
  xs.every((m) => m.routes.every((r) =>
    r.input >= -1 and r.cache >= -1 and r.output >= -1 and
    r.request >= -1 and r.session >= -1))

pure def lawRatesAreWhole(at: int): bool =
  ratesWhole(nearA) and ratesWhole(nearB) and ratesWhole(nearC) and
  ratesWhole(phalaA) and ratesWhole(phalaB) and ratesWhole(tinfoil)
```

### The catalog keeps the ids the models are routed on

The model ids a chat client may send are exactly the chat routes' model
ids.

```quint
pure val chatIds: List[str] =
  catalog.foldl(List(), (acc, m) =>
    acc.concat(m.routes.select((r) => r.endpoint == "chat/completions").listMap((r) => r.modelId)))

pure def providerOf(models: List[CatalogModel], modelId: str): str =
  models.select((m) =>
    m.routes.some((r) => r.endpoint == "chat/completions" and r.modelId == modelId)
  ).nthOr(0, { provider: "near-ai", upstreamId: "", name: "", route: "", context: 0, workload: "", summary: "", mark: "", routes: List() }).provider
```

### Each provider serves a chat model id once

Several providers can route the same model id — that is how the gateway
fails over — but no provider lists it twice.

```quint
pure def chatIdsOncePerProvider(xs: List[CatalogModel]): bool =
  xs.every((m) =>
    m.routes.every((r) =>
      r.endpoint != "chat/completions" or
      m.routes.select((x) => x.endpoint == "chat/completions" and x.modelId == r.modelId).length() == 1))

pure def lawProviderChatIdsUnique(at: int): bool =
  chatIdsOncePerProvider(nearA) and chatIdsOncePerProvider(nearB) and chatIdsOncePerProvider(nearC) and
  chatIdsOncePerProvider(phalaA) and chatIdsOncePerProvider(phalaB) and chatIdsOncePerProvider(tinfoil)
```
