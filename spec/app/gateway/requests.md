# Gateway requests

The ledger of requests the OpenAI-compatible API serves: an authorized
credential, a registered model, and spend recorded exactly once per request.
The credential resolves to the [workspace key registry](../keys.md). This
machine records the authorization snapshot, what was served, and how it ended.

## Domain

### The endpoints and the model registry

The [model catalog](../models.md) owns the endpoint/model pairs; batch uses
the chat route. `endpointPath` names the public route a request log shows,
including `batch/chat` and `videos/generations`. Video generation uses models
from the asynchronous video contract and a live provider quote plus markup.
Other endpoint and model pairs must appear in the model catalog.

```quint
import models as Models from "../models"
import gateway as GatewayContract from "./index"

type Endpoint =
  | ChatCompletions | BatchChatCompletions | Embeddings | Rerank | ResponsesApi | Redact | Systemone
  | ImageGenerations | ImageEdits | AudioSpeech | AudioTranscriptions
  | AudioTranslations | ConvertFile | Realtime | VideoGenerations

pure def catalogEndpoint(endpoint: Endpoint): Models::Endpoint =
  match endpoint {
  | ChatCompletions => Models::ChatCompletions
  | BatchChatCompletions => Models::ChatCompletions
  | Embeddings => Models::Embeddings
  | Rerank => Models::Rerank
  | ResponsesApi => Models::Responses
  | Redact => Models::Redact
  | Systemone => Models::Systemone
  | ImageGenerations => Models::ImagesGenerations
  | ImageEdits => Models::ImagesEdits
  | AudioSpeech => Models::AudioSpeech
  | AudioTranscriptions => Models::AudioTranscriptions
  | AudioTranslations => Models::AudioTranslations
  | ConvertFile => Models::ConvertFile
  | Realtime => Models::Realtime
  | VideoGenerations => Models::VideoGenerations
  }

pure def endpointPath(endpoint: Endpoint): str =
  match endpoint {
  | ChatCompletions => "chat/completions"
  | BatchChatCompletions => "batch/chat"
  | Embeddings => "embeddings"
  | Rerank => "rerank"
  | ResponsesApi => "responses"
  | Redact => "redact"
  | Systemone => "systemone"
  | ImageGenerations => "images/generations"
  | ImageEdits => "images/edits"
  | AudioSpeech => "audio/speech"
  | AudioTranscriptions => "audio/transcriptions"
  | AudioTranslations => "audio/translations"
  | ConvertFile => "convert/file"
  | Realtime => "realtime"
  | VideoGenerations => "videos/generations"
  }

pure def registered(endpoint: Endpoint, model: str): bool =
  if (endpoint == VideoGenerations) GatewayContract::videoGenerationModel(model)
  else Models::catalogRegisters(catalogEndpoint(endpoint), model)
```

### A served request

Each entry keeps the request's reference, the key record the shell resolved
when it authorized the call, the endpoint and model, whether it streams —
including whether a chat completion came through a batch row — the tokens it
has emitted, where it stands and — once — what it was charged.
`charged` is `-1` until the request completes.

```quint
type RequestStatus = Serving | Complete | Failed

type Served = {
  ref: str,
  key: GatewayContract::ServingKey,
  endpoint: Endpoint,
  model: str,
  stream: bool,
  emitted: int,
  status: RequestStatus,
  charged: int
}

type Gateway = { requests: List[Served] }

pure val initial: Gateway = { requests: List() }
```

### Values the checks sample

```quint
pure val refValues = Set("req_alpha", "req_beta", "req_gamma")

pure val keyValues = Set(
  { id: "key_alpha", prefix: "sonnely_live_a", status: GatewayContract::Active, spendLimit: -1, spent: 0 },
  { id: "key_beta", prefix: "sonnely_live_b", status: GatewayContract::Active, spendLimit: 100, spent: 50 },
  { id: "key_gamma", prefix: "sonnely_live_g", status: GatewayContract::Revoked, spendLimit: -1, spent: 0 },
  { id: "key_delta", prefix: "sonnely_live_d", status: GatewayContract::Active, spendLimit: 0, spent: 0 }
)

pure val modelValues = Set("z-ai/glm-5.3-flash", "nomic-embed-text", "pii-filter", "seahorse-480p", "unknown/model")

pure val tokensValues = Set(1, 2, 5)

pure val costValues = Set(0, 7, 250)
```

## Story: Serve a metered completion

> As the gateway, I want to open a request only for a live key and a listed
> model, stream or return its result, and record its spend exactly once, so
> that unauthorized keys never serve and no request is charged twice.

### A request opens only for a serving key and a registered model

The shell resolves the bearer credential to the stored key record and
presents it in the event. An idempotency-keyed retry reuses its reference.
The ledger refuses to open that reference twice. Each route follows its
own authorization and retry rules.

For bearer Chat Completions, the shell rechecks current access and the
request before replaying a successful original response. Using an
idempotency key opts into storing a response of up to 2 MiB outside the
provider. The response is eligible for replay for 24 hours, then cleanup can
remove it while the service is running. A repeat still in flight or with
changed request parameters returns a conflict. A reference with durable
metering effects and no replayable outcome returns an unavailable response
and is never submitted again. A claim without effects may be retried once
the shared metering guard confirms it can be released.

```quint
pure def canOpen(g: Gateway, ref: str, key: GatewayContract::ServingKey, endpoint: Endpoint, model: str): bool =
  key.spent >= 0 and key.spendLimit >= -1 and
  not(g.requests.some((r) => r.ref == ref)) and
  GatewayContract::mayServe(key) and
  registered(endpoint, model)

pure def open(g: Gateway, ref: str, key: GatewayContract::ServingKey, endpoint: Endpoint, model: str, stream: bool): Gateway =
  { requests: g.requests.concat(List({ ref: ref, key: key, endpoint: endpoint, model: model, stream: stream, emitted: 0, status: Serving, charged: -1 })) }
```

### A streamed request emits tokens while it is open

Only a request opened with `stream` emits, and only while it is serving.
Each emission adds a positive number of tokens.

```quint
pure def canEmit(g: Gateway, ref: str, tokens: int): bool =
  tokens > 0 and g.requests.some((r) => r.ref == ref and r.stream and r.status == Serving)

pure def emit(g: Gateway, ref: str, tokens: int): Gateway =
  { requests: g.requests.listMap((r) => if (r.ref == ref) { ...r, emitted: r.emitted + tokens } else r) }
```

### Finishing records the request's spend exactly once

Finishing writes the settled charge and closes the request. A second
finish, emit or fault finds the request already closed and is refused, so
the reference a client is given settles at most one charge. The shell
settles the corresponding workspace key reservation to the actual charge.

```quint
pure def canFinish(g: Gateway, ref: str, cost: int): bool =
  cost >= 0 and g.requests.some((r) => r.ref == ref and r.status == Serving)

pure def finish(g: Gateway, ref: str, cost: int): Gateway =
  { requests: g.requests.listMap((r) => if (r.ref == ref) { ...r, status: Complete, charged: cost } else r) }
```

### A request that cannot be served fails without a charge

```quint
pure def canFault(g: Gateway, ref: str): bool =
  g.requests.some((r) => r.ref == ref and r.status == Serving)

pure def fault(g: Gateway, ref: str): Gateway =
  { requests: g.requests.listMap((r) => if (r.ref == ref) { ...r, status: Failed } else r) }
```

### Every request reference is unique

Two entries that carry the same reference are the same entry — a reference
resolves to exactly one request.

```quint
pure def sameKey(a: GatewayContract::ServingKey, b: GatewayContract::ServingKey): bool =
  a.prefix == b.prefix and a.status == b.status and a.spendLimit == b.spendLimit and a.spent == b.spent

pure def sameServed(a: Served, b: Served): bool =
  a.key.id == b.key.id and sameKey(a.key, b.key) and a.endpoint == b.endpoint and
  a.model == b.model and a.stream == b.stream and a.emitted == b.emitted and
  a.status == b.status and a.charged == b.charged

pure def alwaysRefsUnique(g: Gateway): bool =
  g.requests.every((a) => g.requests.every((b) => a.ref != b.ref or sameServed(a, b)))
```

### Unauthorized keys never serve

Every request in the ledger was opened by a key that could serve at that
moment: active, under its limit, well-formed.

```quint
pure def alwaysOnlyServingKeys(g: Gateway): bool =
  g.requests.every((r) => GatewayContract::mayServe(r.key) and r.key.spent >= 0 and r.key.spendLimit >= -1)
```

### Every request names a registered model

```quint
pure def alwaysRegisteredModels(g: Gateway): bool =
  g.requests.every((r) => registered(r.endpoint, r.model))
```

### Charge is recorded exactly on completion

A completed request carries a non-negative charge; a request still serving
or failed carries none.

```quint
pure def alwaysChargeSettledOnce(g: Gateway): bool =
  g.requests.every((r) => (r.charged >= 0) iff (r.status == Complete))
```

### Emitted tokens never go back

```quint
pure def stepEmittedNeverShrinks(before: Gateway, after: Gateway): bool =
  before.requests.every((b) => after.requests.every((a) => a.ref != b.ref or a.emitted >= b.emitted))
```

### A recorded charge never changes

Once a charge is written it is neither removed nor rewritten — spend is
recorded once.

```quint
pure def stepChargedWrittenOnce(before: Gateway, after: Gateway): bool =
  before.requests.every((b) => after.requests.every((a) => a.ref != b.ref or b.charged < 0 or a.charged == b.charged))
```

### A closed request never reopens

A completed or failed request keeps its status in every later step — a
stream terminates exactly once.

```quint
pure def stepTerminalStays(before: Gateway, after: Gateway): bool =
  before.requests.every((b) => after.requests.every((a) => a.ref != b.ref or b.status == Serving or a.status == b.status))
```

### A settled request cannot emit, settle or fail again

```quint
pure def lawTerminalIsFinal(g: Gateway, ref: str, tokens: int, cost: int): bool =
  not(alwaysRefsUnique(g) and g.requests.some((r) => r.ref == ref and r.status != Serving)) or
  (not(canEmit(g, ref, tokens)) and not(canFinish(g, ref, cost)) and not(canFault(g, ref)))
```

### A request can complete

```quint
pure def sometimesServed(g: Gateway): bool = g.requests.some((r) => r.status == Complete)
```

### A request can fail

```quint
pure def sometimesFailed(g: Gateway): bool = g.requests.some((r) => r.status == Failed)
```

### A stream can emit tokens and terminate

```quint
pure def sometimesStreamed(g: Gateway): bool =
  g.requests.some((r) => r.stream and r.emitted > 1 and r.status == Complete)
```
