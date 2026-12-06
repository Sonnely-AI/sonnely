# Billing

How a workspace pays for inference: deposits of SOL or USDC on Solana fund a
credit balance, and inference charges draw it down. Money moves only when a
transfer the configured cluster has finalized matches a payment intent's
wallet, asset and exact amount, carrying its reference.

- [Ledger](./ledger.md): the credit balance and its append-only entry log.
- [Deposits](./deposits.md): Solana payment intents and how a finalized
  transfer becomes credit.
- [Profit payouts](./payouts.md): margin accounting and externally signed
  treasury payouts.

## Story: Reconcile provider costs

> As an administrator, I want to look up the authoritative NEAR AI cost for
> settled requests, so I can compare customer charges with supplier costs.

### A request can bind one upstream billing identifier

The gateway records a live NEAR AI inference identifier with its Sonnely
request reference. Each identifier and reference belongs to one binding.
The shell matches reports only for completed usage. Requests without
upstream evidence are excluded, including staged requests.

```quint
type ProviderBinding = { reference: str, inferenceId: str }
type ProviderCost = { inferenceId: str, nanoUsd: int }
type MeteringStep = MeteringLedgerReserved | MeteringUsageRecorded | MeteringRequestOpened | MeteringProjectHeld | MeteringKeyHeld | MeteringProviderSubmitted | MeteringClosed

type MeteringReservation = {
  reference: str,
  wallet: str,
  keyId: str,
  keyName: str,
  project: str,
  endpoint: str,
  model: str,
  provider: str,
  stream: bool,
  reserve: int,
  day: str,
  createdAt: int,
  ledgerReserved: bool,
  usageRecorded: bool,
  requestOpened: bool,
  projectHeld: bool,
  keyHeld: bool,
  providerSubmitted: bool,
  closed: bool,
}

type ProviderReconciliation = { bindings: List[ProviderBinding], costs: List[ProviderCost], reviews: List[HeldReview], appliedReviews: Set[str], metering: List[MeteringReservation] }

pure val initial: ProviderReconciliation = { bindings: List(), costs: List(), reviews: List(), appliedReviews: Set(), metering: List() }
pure val referenceValues = Set("", "request-a", "request-b")
pure val inferenceIdValues = Set("", "provider-a", "provider-b")
pure val nanoUsdValues = Set(0, 1250, 3640)

pure def canBindProviderRequest(s: ProviderReconciliation, reference: str, inferenceId: str): bool =
  reference != "" and inferenceId != "" and
  s.bindings.every(row => row.reference != reference and row.inferenceId != inferenceId)

pure def bindProviderRequest(s: ProviderReconciliation, reference: str, inferenceId: str): ProviderReconciliation =
  { ...s, bindings: s.bindings.append({ reference: reference, inferenceId: inferenceId }) }
```

### A positive upstream cost is recorded once for its bound request

A missing or zero report stays pending for a later lookup. A recorded report
is provider-cost evidence in nano-USD. The customer's charge and the payout
ledger have their own accounting rules.

```quint
pure def pendingProviderRequests(s: ProviderReconciliation): List[ProviderBinding] =
  s.bindings.select(binding => s.costs.every(cost => cost.inferenceId != binding.inferenceId))

pure def canRecordProviderCost(s: ProviderReconciliation, inferenceId: str, nanoUsd: int): bool =
  nanoUsd > 0 and not(s.bindings.every(binding => binding.inferenceId != inferenceId)) and
  s.costs.every(cost => cost.inferenceId != inferenceId)

pure def recordProviderCost(s: ProviderReconciliation, inferenceId: str, nanoUsd: int): ProviderReconciliation =
  { ...s, costs: s.costs.append({ inferenceId: inferenceId, nanoUsd: nanoUsd }) }
```

### Bindings and reported costs are append-only

```quint
pure def hasProviderBinding(s: ProviderReconciliation, reference: str, inferenceId: str): bool =
  not(s.bindings.every(row => row.reference != reference or row.inferenceId != inferenceId))

pure def hasProviderCost(s: ProviderReconciliation, inferenceId: str, nanoUsd: int): bool =
  not(s.costs.every(row => row.inferenceId != inferenceId or row.nanoUsd != nanoUsd))

pure def stepProviderEvidenceIsKept(before: ProviderReconciliation, after: ProviderReconciliation): bool =
  before.bindings.every(binding => hasProviderBinding(after, binding.reference, binding.inferenceId)) and
  before.costs.every(cost => hasProviderCost(after, cost.inferenceId, cost.nanoUsd))

pure def alwaysReportNamesABinding(s: ProviderReconciliation): bool =
  s.costs.every(cost => cost.nanoUsd > 0 and not(s.bindings.every(binding => binding.inferenceId != cost.inferenceId)))

pure def sometimesProviderCostIsKnown(s: ProviderReconciliation): bool = s.costs.length() > 0

pure val eval_witness_sometimesProviderCostIsKnown =
  (("bindProviderRequest", "request-a", "provider-a"), ("recordProviderCost", "provider-a", 1250))
```

## Story: Record a held-credit decision

> As an administrator, I want a review decision attached to the request
> before funds are changed, so I can see what happened after a restart.

### A request has one durable review decision

The authorized administrator records an evidence note, the amount in review,
the intended charge and the separate amounts to restore to the key and
project. A recorded decision is applied to the existing ledger and usage
machines. A request whose decision is already recorded keeps that decision.

```quint
type HeldReview = {
  reference: str,
  wallet: str,
  operator: str,
  evidence: str,
  recordedAt: int,
  held: int,
  charged: int,
  keyRefund: int,
  projectRefund: int,
}

pure val walletValues = Set("", "customer")
pure val operatorValues = Set("", "operator")
pure val evidenceValues = Set("", "Reviewed provider evidence")
pure val recordedAtValues = Set(0, 900000)
pure val heldValues = Set(0, 5, 10)
pure val chargedValues = Set(0, 3, 5, 10)
pure val keyRefundValues = Set(0, 5)
pure val projectRefundValues = Set(0, 5)

pure def canRecordHeldReview(s: ProviderReconciliation, reference: str, wallet: str, operator: str, evidence: str, recordedAt: int, held: int, charged: int, keyRefund: int, projectRefund: int): bool =
  reference != "" and wallet != "" and operator != "" and evidence != "" and recordedAt >= 0 and
  held > 0 and charged >= 0 and charged <= held and
  keyRefund >= 0 and keyRefund <= held - charged and
  projectRefund >= 0 and projectRefund <= held - charged and
  s.reviews.every(v => v.reference != reference)

pure def recordHeldReview(s: ProviderReconciliation, reference: str, wallet: str, operator: str, evidence: str, recordedAt: int, held: int, charged: int, keyRefund: int, projectRefund: int): ProviderReconciliation =
  { ...s, reviews: s.reviews.append({ reference: reference, wallet: wallet, operator: operator, evidence: evidence, recordedAt: recordedAt, held: held, charged: charged, keyRefund: keyRefund, projectRefund: projectRefund }) }
```

### A review can be completed once

The shell confirms the ledger and usage changes before marking the review
applied. A retry uses the decision already recorded for the request.

```quint
pure def canCompleteHeldReview(s: ProviderReconciliation, reference: str): bool =
  not(s.reviews.every(review => review.reference != reference)) and not(s.appliedReviews.contains(reference))

pure def completeHeldReview(s: ProviderReconciliation, reference: str): ProviderReconciliation =
  { ...s, appliedReviews: s.appliedReviews.union(Set(reference)) }

pure def sometimesHeldReviewIsApplied(s: ProviderReconciliation): bool = s.appliedReviews.size() > 0

pure val eval_witness_sometimesHeldReviewIsApplied =
  (("recordHeldReview", "request-a", "customer", "operator", "Reviewed provider evidence", 900000, 5, 0, 5, 5), ("completeHeldReview", "request-a"))
```

## Story: Recover metered inference after a crash

> As an operator, I want the first durable fact of a metered request to be
> enough to reconstruct its local state, so a restart never leaves an
> invisible ledger reservation.

### The reconciliation machine owns recovery facts

The ledger owns money, usage owns customer-visible rows, requests own their
lifecycle, and key and project machines own budget counters. The provider
reconciliation machine owns only the recovery facts needed to put those
machines back into one terminal state. It records the request before money
moves. Each local progress marker is written after its step is accepted. The
gateway records its intent once before contacting a provider, and recovery
treats that intent as possible submission. With a missing local marker,
recovery derives the owning machine's state or leaves the evidenced request
for operator review.

```quint
pure val keyIdValues = Set("", "key-a")
pure val keyNameValues = Set("Console", "CI key")
pure val projectValues = Set("", "project-a")
pure val endpointValues = Set("Chat", "Embedding")
pure val modelValues = Set("z-ai/glm-5.3-flash", "openai/gpt-5.2")
pure val providerValues = Set("NearAI", "Phala", "Tinfoil")
pure val reserveValues = Set(1, 10)
pure val dayValues = Set("2026-01-01")
pure val createdAtValues = Set(0, 900000)
pure val markerValues = Set(MeteringLedgerReserved, MeteringUsageRecorded, MeteringRequestOpened, MeteringProjectHeld, MeteringKeyHeld, MeteringProviderSubmitted, MeteringClosed)

pure def canRecordMetering(s: ProviderReconciliation, reference: str, wallet: str, keyId: str, keyName: str, project: str, endpoint: str, model: str, provider: str, stream: bool, reserve: int, day: str, createdAt: int): bool =
  reference != "" and wallet != "" and keyName != "" and endpoint != "" and model != "" and provider != "" and
  reserve > 0 and day != "" and createdAt >= 0 and s.metering.every(row => row.reference != reference)

pure def recordMetering(s: ProviderReconciliation, reference: str, wallet: str, keyId: str, keyName: str, project: str, endpoint: str, model: str, provider: str, stream: bool, reserve: int, day: str, createdAt: int): ProviderReconciliation =
  { ...s, metering: s.metering.append({
      reference: reference, wallet: wallet, keyId: keyId, keyName: keyName, project: project,
      endpoint: endpoint, model: model, provider: provider, stream: stream, reserve: reserve, day: day, createdAt: createdAt,
      ledgerReserved: false, usageRecorded: false, requestOpened: false, projectHeld: false, keyHeld: false,
      providerSubmitted: false, closed: false }) }
```

### Recovery markers are monotonic and close once

A marker only moves false to true. Provider submission intent can be recorded
once. Closing is terminal. The shell starts recovery from ledger reserve
entries and the recovery facts, so a crash before row creation is still
visible exactly once.

```quint
pure def meteringMarked(row: MeteringReservation, marker: MeteringStep): MeteringReservation =
  if (marker == MeteringLedgerReserved) { ...row, ledgerReserved: true }
  else if (marker == MeteringUsageRecorded) { ...row, usageRecorded: true }
  else if (marker == MeteringRequestOpened) { ...row, requestOpened: true }
  else if (marker == MeteringProjectHeld) { ...row, projectHeld: true }
  else if (marker == MeteringKeyHeld) { ...row, keyHeld: true }
  else if (marker == MeteringProviderSubmitted) { ...row, providerSubmitted: true }
  else { ...row, closed: true }

pure def canMarkMetering(s: ProviderReconciliation, reference: str, marker: MeteringStep): bool =
  reference != "" and s.metering.some(row => row.reference == reference and not(row.closed)
    and (marker != MeteringProviderSubmitted or not(row.providerSubmitted)))

pure def markMetering(s: ProviderReconciliation, reference: str, marker: MeteringStep): ProviderReconciliation =
  { ...s, metering: s.metering.listMap(row => if (row.reference == reference) meteringMarked(row, marker) else row) }

pure def sometimesMeteringIsOpen(s: ProviderReconciliation): bool =
  s.metering.some(row => not(row.closed))

pure def sometimesMeteringIsClosed(s: ProviderReconciliation): bool =
  s.metering.some(row => row.closed)

pure val eval_witness_sometimesMeteringIsOpen =
  (("recordMetering", "request-a", "customer", "key-a", "Console", "project-a", "Chat", "z-ai/glm-5.3-flash", "NearAI", true, 10, "2026-01-01", 900000),
   ("markMetering", "request-a", MeteringLedgerReserved))

pure val eval_witness_sometimesMeteringIsClosed =
  (("recordMetering", "request-a", "customer", "key-a", "Console", "project-a", "Chat", "z-ai/glm-5.3-flash", "NearAI", true, 10, "2026-01-01", 900000),
   ("markMetering", "request-a", MeteringClosed))
```

### A claim with no request effects can be retried

The shell may discard an open claim for its exact start time only while it
owns the reference exclusively and the ledger, usage and request machines
show no reservation, release, charge, row or request. A stale claim is
checked during recovery. A definite refusal to reserve is checked immediately.
Any recovery marker, provider binding or held-credit review keeps the claim
for reconciliation. After discard, the original reference may be used again.

```quint
pure def isUnreservedMetering(row: MeteringReservation): bool =
  not(row.closed or row.ledgerReserved or row.usageRecorded or row.requestOpened
    or row.projectHeld or row.keyHeld or row.providerSubmitted)

pure def canDiscardUnreservedMetering(s: ProviderReconciliation, reference: str, createdAt: int): bool =
  s.metering.some(row => row.reference == reference and row.createdAt == createdAt and isUnreservedMetering(row))
  and s.bindings.every(binding => binding.reference != reference)
  and s.reviews.every(review => review.reference != reference)

pure def discardUnreservedMetering(s: ProviderReconciliation, reference: str, createdAt: int): ProviderReconciliation =
  { ...s, metering: s.metering.select(row =>
    row.reference != reference or row.createdAt != createdAt or not(isUnreservedMetering(row))) }
```
