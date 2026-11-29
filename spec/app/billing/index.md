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

### A completed request can bind one upstream billing identifier

The gateway records a live NEAR AI inference identifier with its Sonnely
request reference. Each identifier and reference belongs to one binding.
The shell matches reports only for completed usage. Requests without
upstream evidence are excluded, including staged requests.

```quint
type ProviderBinding = { reference: str, inferenceId: str }
type ProviderCost = { inferenceId: str, nanoUsd: int }
type ProviderReconciliation = { bindings: List[ProviderBinding], costs: List[ProviderCost] }

pure val initial: ProviderReconciliation = { bindings: List(), costs: List() }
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
pure def stepProviderEvidenceIsKept(before: ProviderReconciliation, after: ProviderReconciliation): bool =
  before.bindings.every(binding => not(after.bindings.every(row => row != binding))) and
  before.costs.every(cost => not(after.costs.every(row => row != cost)))

pure def alwaysReportNamesABinding(s: ProviderReconciliation): bool =
  s.costs.every(cost => cost.nanoUsd > 0 and not(s.bindings.every(binding => binding.inferenceId != cost.inferenceId)))

pure def sometimesProviderCostIsKnown(s: ProviderReconciliation): bool = s.costs.length() > 0

pure val eval_witness_sometimesProviderCostIsKnown =
  (("bindProviderRequest", "request-a", "provider-a"), ("recordProviderCost", "provider-a", 1250))
```
