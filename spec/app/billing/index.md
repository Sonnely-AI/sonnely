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
type ProviderReconciliation = { bindings: List[ProviderBinding], costs: List[ProviderCost], reviews: List[HeldReview], appliedReviews: Set[str] }

pure val initial: ProviderReconciliation = { bindings: List(), costs: List(), reviews: List(), appliedReviews: Set() }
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
