# Gateway

The OpenAI-compatible inference API and its metering. The public surface
lives under `/api/sonnely/v1`: chat completions (JSON and streamed SSE),
embeddings, rerank, responses, redact, systemone, image generations and
edits, audio speech, transcriptions and translations, file conversion,
asynchronous video generation, the model catalog, provider inventory and the
authenticated key's status. A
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

## Story: Generate a private video with credits

> As a signed-in creator, I want to confirm that I am at least 18, accept a
> quoted maximum, start one private video job, and return to download the
> result before it expires.

### A video age confirmation belongs to the wallet that accepted it

A signed-in wallet can declare that its user is at least 18. The server
records the confirmation for that wallet and requires it for the wallet's
video quote, job submission, job view, and playback. The declaration
records the user's statement. Public generation follows the deployment's
age-verification requirements.

```quint
type VideoAgeConfirmation = { wallet: str, confirmedAt: int }

pure def hasVideoAgeConfirmation(confirmation: VideoAgeConfirmation, wallet: str, now: int): bool =
  wallet != "" and confirmation.wallet == wallet and 0 <= confirmation.confirmedAt and confirmation.confirmedAt <= now
```

### A video quote and submission use the selected clip length

A single clip can be 5, 8, 10, 12 or 15 seconds long. An omitted length
means 5 seconds. A quote uses the provider's exact price for the selected
model and length. Changing either requires a new quote and agreement.
Submission uses the agreed selection for both its live price check and the
provider request. The bearer API exposes the same selection and asynchronous
job truth to workspace inference keys; it does not present generation as a
synchronous completion. Its reserved usage is not an orphaned synchronous
request while the asynchronous job is still submitting, queued, or under
review; terminal provider evidence or held-credit review resolves it.

```quint
pure val defaultVideoClipLength: int = 5
pure val videoClipLengths: List[int] = List(defaultVideoClipLength, 8, 10, 12, 15)

pure def videoClipLengthAllowed(seconds: int): bool =
  videoClipLengths.select((offered) => offered == seconds).length() > 0

pure val videoGenerationModels: Set[str] = Set("seahorse-480p", "seahorse-720p", "seahorse-1080p")

pure def videoGenerationModel(model: str): bool = videoGenerationModels.contains(model)
```

### Only the originating workspace key can retrieve a public video

A public video's stored grant binds the wallet, key identifier and project
when the API admits its submission. Polling and media require an active
inference key matching all three. Browser jobs have no public grant and
stay in their own job namespace. The first admitted submission binds the
normalized model, length, prompt and ceiling to its idempotency key through
a fingerprint; a retry only projects the original job when that fingerprint
matches. The job stores no raw prompt for the public API.

```quint
type PublicVideoOwner = { wallet: str, keyId: str, project: str }

pure def publicVideoOwnedBy(owner: PublicVideoOwner, presented: PublicVideoOwner): bool =
  presented.wallet != "" and presented.keyId != "" and owner == presented

pure def publicVideoSameRequest(savedFingerprint: str, presentedFingerprint: str): bool =
  savedFingerprint != "" and savedFingerprint == presentedFingerprint
```

### A video job begins empty and keeps only submission and delivery metadata

One machine owns one durable job reference. Its terms bind the reference,
wallet, quoted ceiling in micro-dollars, and submission deadline. The phases
carry opaque provider or artifact identifiers as needed. The recorded deadline
and the claim window give a pending job its original start time. Prompts, access
credentials, download URLs, and video bytes are outside the job state.

```quint
type VideoTerms = { ref: str, wallet: str, maxCharge: int, claimUntil: int }

type VideoPhase =
  | VideoSubmitting
  | VideoQueued({ upstreamId: str, pollUntil: int })
  | VideoReview({ upstreamId: str })
  | VideoReady({ artifactId: str, charge: int, expiresAt: int })
  | VideoFailed
  | VideoExpired({ charge: int })

type VideoJob = VideoNew | VideoStarted({ terms: VideoTerms, phase: VideoPhase })

pure val initial: VideoJob = VideoNew

pure val videoClaimWindowMs: int = 60000
pure val videoPollWindowMs: int = 1800000
pure val videoArtifactWindowMs: int = 3600000

pure def videoStartedAt(terms: VideoTerms, claimWindow: int): int =
  if (terms.claimUntil >= claimWindow) terms.claimUntil - claimWindow else 0

pure def videoForWallet(v: VideoJob, wallet: str): bool =
  match v { | VideoNew => false | VideoStarted(j) => j.terms.wallet == wallet }

pure def videoUpstreamId(phase: VideoPhase): str =
  match phase { | VideoQueued(q) => q.upstreamId | VideoReview(r) => r.upstreamId | _ => "" }
```

### A job can be claimed for submission only once with the wallet's quoted ceiling

Only an empty job accepts a claim. The application resolves the owner and
accepts the quote before claiming the job. It records the claim before any
provider submission. A retried request for the same job reads the persisted
state.

```quint
pure def canClaimVideo(v: VideoJob, ref: str, wallet: str, maxCharge: int, claimUntil: int): bool =
  v == VideoNew and ref != "" and wallet != "" and maxCharge >= 0 and claimUntil > 0

pure def claimVideo(v: VideoJob, ref: str, wallet: str, maxCharge: int, claimUntil: int): VideoJob =
  VideoStarted({ terms: { ref: ref, wallet: wallet, maxCharge: maxCharge, claimUntil: claimUntil }, phase: VideoSubmitting })
```

### A provider's acknowledgement makes a submitted job available for polling

Only a job in submission can record its provider identifier and the deadline
for retrieving its result.

```quint
pure def canQueueVideo(v: VideoJob, upstreamId: str, pollUntil: int): bool =
  match v {
  | VideoNew => false
  | VideoStarted(j) => j.phase == VideoSubmitting and upstreamId != "" and pollUntil > 0
  }

pure def queueVideo(v: VideoJob, upstreamId: str, pollUntil: int): VideoJob =
  match v {
  | VideoNew => v
  | VideoStarted(j) => VideoStarted({ ...j, phase: VideoQueued({ upstreamId: upstreamId, pollUntil: pollUntil }) })
  }
```

### An uncertain submission or delivery goes to review

If submission or delivery is uncertain, or passes its deadline, the
application routes it to review and retains any known provider identifier.
Neither polling nor reviewing creates a new submission claim.

```quint
pure def pendingVideo(phase: VideoPhase): bool =
  match phase { | VideoSubmitting => true | VideoQueued(_) => true | _ => false }

pure def canReviewVideo(v: VideoJob): bool =
  match v { | VideoNew => false | VideoStarted(j) => pendingVideo(j.phase) }

pure def reviewVideo(v: VideoJob): VideoJob =
  match v {
  | VideoNew => v
  | VideoStarted(j) => VideoStarted({ ...j, phase: VideoReview({ upstreamId: videoUpstreamId(j.phase) }) })
  }
```

### A confirmed no-charge failure ends the job

A pending or reviewed job can fail once the application confirms no customer
charge is due. A failed job has no downloadable result and no charge.

```quint
pure def reviewVideoPhase(phase: VideoPhase): bool =
  match phase { | VideoReview(_) => true | _ => false }

pure def canFailVideo(v: VideoJob): bool =
  match v { | VideoNew => false | VideoStarted(j) => pendingVideo(j.phase) or reviewVideoPhase(j.phase) }

pure def failVideo(v: VideoJob): VideoJob =
  match v { | VideoNew => v | VideoStarted(j) => VideoStarted({ ...j, phase: VideoFailed }) }
```

### A verified result settles once at or below the quoted ceiling

A queued job, or a reviewed job with confirmed delivery, becomes ready with
an available artifact and its expiry. The customer charge must be within the
accepted ceiling. The application supplies the artifact identifier and its
settled charge after confirming delivery.

```quint
pure def readyFromVideo(phase: VideoPhase): bool =
  match phase { | VideoQueued(_) => true | VideoReview(_) => true | _ => false }

pure def canFinishVideo(v: VideoJob, artifactId: str, charge: int, expiresAt: int, now: int): bool =
  match v {
  | VideoNew => false
  | VideoStarted(j) => readyFromVideo(j.phase) and artifactId != "" and
      charge >= 0 and charge <= j.terms.maxCharge and now >= 0 and expiresAt > now
  }

pure def finishVideo(v: VideoJob, artifactId: str, charge: int, expiresAt: int, now: int): VideoJob =
  match v {
  | VideoNew => v
  | VideoStarted(j) => VideoStarted({ ...j, phase: VideoReady({ artifactId: artifactId, charge: charge, expiresAt: expiresAt }) })
  }
```

### An artifact expires without changing the paid amount

Only a ready artifact can expire, and only at or after its expiry. An
expired job keeps its charge and no longer identifies a downloadable artifact.

```quint
pure def videoExpiryReached(phase: VideoPhase, now: int): bool =
  match phase { | VideoReady(r) => now >= r.expiresAt | _ => false }

pure def expireVideoPhase(phase: VideoPhase): VideoPhase =
  match phase { | VideoReady(r) => VideoExpired({ charge: r.charge }) | _ => phase }

pure def canExpireVideo(v: VideoJob, now: int): bool =
  match v { | VideoNew => false | VideoStarted(j) => videoExpiryReached(j.phase, now) }

pure def expireVideo(v: VideoJob, now: int): VideoJob =
  match v {
  | VideoNew => v
  | VideoStarted(j) => VideoStarted({ ...j, phase: expireVideoPhase(j.phase) })
  }
```

### Artifact bytes have one owning job and a bounded lifetime

The durable artifact key belongs to one wallet and job reference. A job in
submission, polling, or review may retain bytes before its final delivery
deadline, 90 minutes after the claim deadline. The polling deadline can send a
job to review earlier. Once ready, only the artifact named by the job may be
downloaded, and only before its recorded expiry. Remove bytes whose job is
missing or known to no longer retain them.

```quint
pure def videoArtifactExpiry(terms: VideoTerms): int =
  terms.claimUntil + videoPollWindowMs + videoArtifactWindowMs

pure def videoReadyArtifactMatches(phase: VideoPhase, artifactId: str, now: int): bool =
  match phase {
  | VideoReady(r) => r.artifactId == artifactId and now >= 0 and now < r.expiresAt
  | _ => false
  }

pure def videoArtifactAvailable(v: VideoJob, artifactId: str, now: int): bool =
  match v {
  | VideoNew => false
  | VideoStarted(j) => videoReadyArtifactMatches(j.phase, artifactId, now)
  }

pure def videoDeliveryOpen(phase: VideoPhase): bool =
  match phase {
  | VideoSubmitting => true
  | VideoQueued(_) => true
  | VideoReview(_) => true
  | _ => false
  }

pure def videoArtifactRetained(v: VideoJob, artifactId: str, now: int): bool =
  match v {
  | VideoNew => false
  | VideoStarted(j) =>
      if (videoDeliveryOpen(j.phase)) now >= 0 and now < videoArtifactExpiry(j.terms)
      else videoArtifactAvailable(v, artifactId, now)
  }
```

### Every recorded charge stays within the accepted quote

```quint
pure def videoCharge(phase: VideoPhase): int =
  match phase { | VideoReady(r) => r.charge | VideoExpired(e) => e.charge | _ => 0 }

pure def alwaysVideoChargeWithinQuote(v: VideoJob): bool =
  match v {
  | VideoNew => true
  | VideoStarted(j) => videoCharge(j.phase) >= 0 and videoCharge(j.phase) <= j.terms.maxCharge
  }
```

### A claimed job keeps its identity and quote

```quint
pure def stepVideoTermsStay(before: VideoJob, after: VideoJob): bool =
  match before {
  | VideoNew => true
  | VideoStarted(b) => match after { | VideoNew => false | VideoStarted(a) => a.terms == b.terms }
  }
```

### A video can become ready, expire, fail without a charge, or require review

```quint
pure def videoReady(phase: VideoPhase): bool =
  match phase { | VideoReady(_) => true | _ => false }

pure def videoExpired(phase: VideoPhase): bool =
  match phase { | VideoExpired(_) => true | _ => false }

pure def sometimesVideoReady(v: VideoJob): bool =
  match v { | VideoNew => false | VideoStarted(j) => videoReady(j.phase) }

pure def sometimesVideoExpires(v: VideoJob): bool =
  match v { | VideoNew => false | VideoStarted(j) => videoExpired(j.phase) }

pure def sometimesVideoFails(v: VideoJob): bool =
  match v { | VideoNew => false | VideoStarted(j) => j.phase == VideoFailed }

pure def sometimesVideoReviewed(v: VideoJob): bool =
  match v { | VideoNew => false | VideoStarted(j) => reviewVideoPhase(j.phase) }

pure val refValues = Set("", "video_a")
pure val walletValues = Set("", "creator")
pure val maxChargeValues = Set(-1, 0, 90000)
pure val claimUntilValues = Set(0, 100)
pure val upstreamIdValues = Set("", "provider_a")
pure val pollUntilValues = Set(0, 1000)
pure val artifactIdValues = Set("", "artifact_a")
pure val chargeValues = Set(-1, 0, 90000, 90001)
pure val expiresAtValues = Set(0, 500)
pure val nowValues = Set(-1, 0, 500, 1000)

pure val eval_witness_sometimesVideoReady =
  (("claimVideo", "video_a", "creator", 90000, 100), ("queueVideo", "provider_a", 1000), ("finishVideo", "artifact_a", 90000, 500, 100))

pure val eval_witness_sometimesVideoExpires =
  (("claimVideo", "video_a", "creator", 90000, 100), ("queueVideo", "provider_a", 1000), ("finishVideo", "artifact_a", 90000, 500, 100), ("expireVideo", 500))

pure val eval_witness_sometimesVideoFails =
  (("claimVideo", "video_a", "creator", 90000, 100), "reviewVideo", "failVideo")

pure val eval_witness_sometimesVideoReviewed =
  (("claimVideo", "video_a", "creator", 90000, 100), ("queueVideo", "provider_a", 1000), "reviewVideo")
```
