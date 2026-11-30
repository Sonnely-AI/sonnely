# Gateway

The OpenAI-compatible inference API and its metering. The public surface
lives under `/api/sonnely/v1`: chat completions (JSON and streamed SSE),
embeddings, rerank, responses, redact, systemone, image generations and
edits, audio speech, transcriptions and translations, file conversion, the
model catalog, provider inventory and the authenticated key's status. A
resumable batch sends its rows through `/api/sonnely/batch/chat`, and the
retired `/api/v1` answers `410`.

Provider calls sit behind the gateway's inference service. In staging the
synchronous OpenAI-shaped routes return deterministic completions in that
wire shape, while the realtime transcription route refuses the WebSocket
upgrade when no realtime provider is configured. The specs here never claim
invented inference.

- [Workspace keys](../keys.md): bearer-key authorization and metered spend
  share the active workspace key registry.
- [Requests](./requests.md): the ledger of served requests — authorized,
  registered, charged exactly once.
- [Realtime](./realtime.md): the metered WebSocket transcription session.
- [Batch](./batch.md): the resumable, client-owned batch job lifecycle.


## Domain

### Requests carry a snapshot of the authorized credential

The workspace key registry owns credential lifecycle and spend. The gateway
stores the id, display prefix, status and spend at authorization in the
request or realtime session. The snapshot keeps the same field names;
an uncapped key or signed-in console session uses a spend limit of `-1`.
Only an active credential below its limit can serve.

```quint
type ServingKeyStatus = Active | Revoked
type ServingKey = { id: str, prefix: str, status: ServingKeyStatus, spendLimit: int, spent: int }

pure def mayServe(key: ServingKey): bool =
  key.status == Active and (key.spendLimit < 0 or key.spent < key.spendLimit)
```

### The realtime endpoint takes its dedicated transcription model

The realtime protocol, model catalog and gateway accept the same model id
for the dedicated realtime transcription route.

```quint
pure val realtimeModelId: str = "voxtral-mini-4b-realtime"
```
