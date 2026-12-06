# Usage

Every inference request is metered as a row the Usage console rolls up: the
request's model, provider, key, tokens, cost and status. A request is
`Pending` while its cost is reserved, then `Complete` when charged,
`Failed` when released, or `Unreported` when it goes under review. Request
logs reflect the status once the request leaves `Pending`.

## Domain

### A metered request

`cached` and `providerMs` are `-1` when the provider did not measure them.
`keyId` is `""` for requests not made through a key (the console itself).
`project` is the team project the key belongs to, or `""` for workspace use.
Cost is micro-USD.

```quint
type Status = Pending | Complete | Failed | Unreported

type Provider = NearAI | Phala | Tinfoil | Nureta

type Row = {
  id: str,
  time: int,
  keyName: str,
  keyId: str,
  project: str,
  wallet: str,
  model: str,
  provider: Provider,
  input: int,
  output: int,
  cached: int,
  cost: int,
  providerMs: int,
  status: Status,
}

type Usage = { rows: List[Row] }
```

### The meter starts empty

```quint
pure val initial: Usage = { rows: List() }
```

```quint
pure def rowWithId(u: Usage, id: str): List[Row] = u.rows.select(r => r.id == id)

pure def ownedRowWithId(u: Usage, id: str, wallet: str): List[Row] =
  u.rows.select(r => r.id == id and r.wallet == wallet)

pure val byValues = Set("w1", "w2")
pure val idValues = Set("r1", "r2", "r3")
pure val timeValues = Set(0, 86400000, 172800000)
pure val nowValues = Set(0, 900000, 87300000, 173700000)
pure val keyNameValues = Set("CI key", "Console")
pure val keyIdValues = Set("", "k1")
pure val projectValues = Set("", "p1")
pure val modelValues = Set("deepseek-ai/DeepSeek-V4.1", "openai/gpt-5.2")
pure val inputValues = Set(0, 100, 500)
pure val outputValues = Set(0, 50, 300)
pure val cachedValues = Set(-1, 0, 100)
pure val costValues = Set(0, 1, 120000)
pure val providerMsValues = Set(-1, 0, 500, 2500)
pure val providerValues = Set(NearAI, Phala, Tinfoil, Nureta)
pure val statusValues = Set(Pending, Complete, Failed, Unreported)
pure val sinceValues = Set(0, 86400000)
pure val rowsValues = Set(List()).union(Set(List(
  { id: "r1", time: 1000, keyName: "CI key", keyId: "k1", project: "p1", wallet: "w1", model: "deepseek-ai/DeepSeek-V4.1", provider: NearAI,
    input: 10, output: 5, cached: 3, cost: 100, providerMs: 40, status: Complete },
  { id: "r2", time: 2000, keyName: "Console", keyId: "", project: "", wallet: "w1", model: "openai/gpt-5.2", provider: Phala,
    input: 0, output: 0, cached: -1, cost: 50, providerMs: -1, status: Pending })))
```

## Story: Meter a request

> As the gateway, I want to record each request's reserved cost when it
> starts and its serving provider, tokens and final outcome when it ends, so
> that the ledger shows what was charged, released or held.

### A request is recorded with a reserved cost

Each request id is unique. The pending row records the selected provider and
the nonnegative reserved cost.

```quint
pure def canRecord(u: Usage, by: str, id: str, time: int, keyName: str, keyId: str, project: str, model: str, provider: Provider, cost: int): bool =
  by != "" and id != "" and keyName != "" and model != "" and cost >= 0 and time >= 0
  and u.rows.every(r => r.id != id)

pure def record(u: Usage, by: str, id: str, time: int, keyName: str, keyId: str, project: str, model: str, provider: Provider, cost: int): Usage =
  { rows: u.rows.append({
      id: id, time: time, keyName: keyName, keyId: keyId, project: project, wallet: by, model: model, provider: provider,
      input: 0, output: 0, cached: -1, cost: cost, providerMs: -1, status: Pending }) }
```

### A pending request settles with its real usage

Charging records the provider that served the request, including a successful
fallback, with its input and output tokens, final charge and measurements. A
cached token count never exceeds the input.

```quint
pure def canCharge(u: Usage, by: str, id: str, input: int, output: int, cached: int, cost: int, providerMs: int, provider: Provider): bool =
  ownedRowWithId(u, id, by).some(r => r.status == Pending)
  and input >= 0 and output >= 0 and cost >= 0
  and cached >= -1 and cached <= input and providerMs >= -1

pure def charge(u: Usage, by: str, id: str, input: int, output: int, cached: int, cost: int, providerMs: int, provider: Provider): Usage =
  { rows: u.rows.listMap(r =>
      if (r.id == id and r.wallet == by) { ...r, input: input, output: output, cached: cached, cost: cost, providerMs: providerMs, provider: provider, status: Complete }
      else r) }
```

### A pending request can fail or go under review

A stream that dies after serving part of its answer never reports its usage:
the row goes under review with the serving provider, estimated tokens and
the charge actually captured, never more than the reserve. The shell
estimates one token per four Unicode characters in the serialized input
with framing allowance and in the served text, reasoning and tool calls.
The size used to cap or reserve a request can be more conservative. A
failed and released request records zero charge.

```quint
pure def canRelease(u: Usage, by: str, id: str): bool = ownedRowWithId(u, id, by).some(r => r.status == Pending)

pure def release(u: Usage, by: str, id: str): Usage =
  { rows: u.rows.listMap(r => if (r.id == id and r.wallet == by) { ...r, cost: 0, status: Failed } else r) }

pure def canUnreported(u: Usage, by: str, id: str, input: int, output: int, cost: int, provider: Provider): bool =
  ownedRowWithId(u, id, by).some(r => r.status == Pending and input >= 0 and output >= 0 and cost >= 0 and cost <= r.cost)

pure def unreported(u: Usage, by: str, id: str, input: int, output: int, cost: int, provider: Provider): Usage =
  { rows: u.rows.listMap(r => if (r.id == id and r.wallet == by) { ...r, input: input, output: output, cost: cost, provider: provider, status: Unreported } else r) }
```

### Every usage row belongs to the wallet that metered it

The wallet is part of the row, and the trusted sender of record and settlement
events must be that wallet. The API derives the sender from the verified
session or from the already authenticated key owner inside the gateway; it
never trusts a wallet supplied by the client. Reads project rows for the
session wallet; rows tagged with a team project are also visible to members of
the owning team, while workspace rows remain private to the requester.

```quint
pure def visibleRows(u: Usage, wallet: str, teamProjects: Set[str]): List[Row] =
  u.rows.select(r => r.wallet == wallet or (r.project != "" and teamProjects.contains(r.project)))

pure def stepWalletNeverChanges(before: Usage, after: Usage): bool =
  before.rows.every(r => rowWithId(after, r.id).every(a => a.wallet == r.wallet))
```

### A pending row carries no measurements yet

```quint
pure def alwaysPendingIsClean(u: Usage): bool =
  u.rows.every(r =>
    r.status != Pending
    or (r.input == 0 and r.output == 0 and r.cached == -1 and r.providerMs == -1))
```

### Every row is well formed and uniquely identified

```quint
pure def alwaysRowsAreWellFormed(u: Usage): bool =
  u.rows.every(r =>
    r.id != "" and r.wallet != "" and r.keyName != "" and r.model != "" and r.time >= 0
    and r.input >= 0 and r.output >= 0 and r.cost >= 0
    and r.cached >= -1 and r.cached <= r.input and r.providerMs >= -1)
  and u.rows.every(r => u.rows.select(o => o.id == r.id).length() == 1)
```

### Rows are never removed and settled rows never change

Complete and failed rows stay fixed. An unreported row remains open for a
review of the provider evidence.

```quint
pure def stepRowsOnlyGrow(before: Usage, after: Usage): bool =
  before.rows.every(r => rowWithId(after, r.id).length() == 1)

pure def stepSettledRowsAreFixed(before: Usage, after: Usage): bool =
  before.rows.every(r =>
    r.status == Pending or r.status == Unreported or rowWithId(after, r.id).every(a => a == r))
```

### A pending row can only settle, fail or go under review

Its identity and original request details stay fixed. Only a completed or
partially served request can replace the selected provider with the one that
served it.

```quint
pure def stepPendingSettles(before: Usage, after: Usage): bool =
  before.rows.every(r =>
    r.status != Pending
    or rowWithId(after, r.id).every(a =>
      a == r or (a.status != Pending and a.id == r.id and a.time == r.time and a.keyName == r.keyName
                 and a.keyId == r.keyId and a.project == r.project and a.wallet == r.wallet and a.model == r.model
                 and (a.provider == r.provider or a.status == Complete or a.status == Unreported))))
```

### A request can complete and one can be held

```quint
pure def sometimesCompleted(u: Usage): bool = u.rows.some(r => r.status == Complete)

pure def sometimesHeld(u: Usage): bool = u.rows.some(r => r.status == Pending or r.status == Unreported)
```

## Story: Resolve held credit

> As an administrator, I want to record a verified charge or return the
> customer's held credit, with an audit note that explains the decision.

### A held amount can only be resolved within the amount under review

An unreported request can be reviewed immediately. A pending request
becomes eligible after 15 minutes, past the maximum lifetime of a live
stream, while it remains pending. The background sweep also reconciles stale
pending requests against the ledger. It releases any remaining hold when
the request was abandoned before provider submission, and it preserves a
charge already in the ledger. A submitted asynchronous video reservation
remains held until delivery, a terminal provider failure, or a review that
returns the credit. Verified delivery can charge it. A zero final charge
marks the usage failed. A positive charge marks it
complete. Other measurements and the request's identity remain.

```quint
pure val pendingReviewMs = 900000

pure def heldCreditMayBeReviewed(row: Row, now: int): bool =
  row.cost > 0 and (row.status == Unreported or (row.status == Pending and now - row.time >= pendingReviewMs))

pure def canResolveHeld(u: Usage, by: str, id: str, cost: int, now: int): bool =
  ownedRowWithId(u, id, by).some(r => heldCreditMayBeReviewed(r, now) and cost >= 0 and cost <= r.cost)

pure def resolveHeld(u: Usage, by: str, id: str, cost: int, now: int): Usage =
  { rows: u.rows.listMap(r =>
      if (r.id == id and r.wallet == by and heldCreditMayBeReviewed(r, now)) {
        ...r, cost: cost, status: (if (cost == 0) Failed else Complete)
      } else r) }
```

## Story: Roll usage up

> As a workspace member, I want totals, per-day series and breakdowns by
> model, provider and key over a date range, so that I can see where spend
> goes and export it.

### Totals are the sum of their rows

Spend counts only completed requests; held counts pending and unreported
reservations; cached input counts only rows that reported it.

```quint
type Totals = { requests: int, complete: int, failed: int, input: int, output: int, spend: int, held: int, cached: int, cacheSamples: int }

pure def totals(rows: List[Row]): Totals =
  rows.foldl({ requests: 0, complete: 0, failed: 0, input: 0, output: 0, spend: 0, held: 0, cached: 0, cacheSamples: 0 },
    (t, r) => {
      requests: t.requests + 1,
      complete: t.complete + (if (r.status == Complete) 1 else 0),
      failed: t.failed + (if (r.status == Failed) 1 else 0),
      input: t.input + r.input,
      output: t.output + r.output,
      spend: t.spend + (if (r.status == Complete) r.cost else 0),
      held: t.held + (if (r.status == Pending or r.status == Unreported) r.cost else 0),
      cached: t.cached + (if (r.cached >= 0) r.cached else 0),
      cacheSamples: t.cacheSamples + (if (r.cached >= 0) 1 else 0),
    })

pure def completeCost(rows: List[Row]): int =
  rows.foldl(0, (total, r) => if (r.status == Complete) total + r.cost else total)

pure def heldCost(rows: List[Row]): int =
  rows.foldl(0, (total, r) => if (r.status == Pending or r.status == Unreported) total + r.cost else total)

pure def lawSpendIsCompleteCost(rows: List[Row]): bool = totals(rows).spend == completeCost(rows)

pure def lawHeldIsUnresolvedCost(rows: List[Row]): bool = totals(rows).held == heldCost(rows)

pure def lawRequestsCountRows(rows: List[Row]): bool = totals(rows).requests == rows.length()
```

### Period filters keep only what is inside the window

```quint
pure def within(rows: List[Row], since: int): List[Row] = rows.select(r => r.time >= since)

pure def byKey(rows: List[Row], keyId: str): List[Row] = rows.select(r => r.keyId == keyId)

pure def byModel(rows: List[Row], model: str): List[Row] = rows.select(r => r.model == model)

pure def byProvider(rows: List[Row], provider: Provider): List[Row] = rows.select(r => r.provider == provider)

pure def byStatus(rows: List[Row], status: Status): List[Row] = rows.select(r => r.status == status)

pure def lawWithinKeepsRecent(rows: List[Row], since: int): bool =
  within(rows, since).every(r => r.time >= since)

pure def lawFiltersKeepMatches(rows: List[Row], keyId: str, model: str, provider: Provider, status: Status): bool =
  byKey(rows, keyId).every(r => r.keyId == keyId)
  and byModel(rows, model).every(r => r.model == model)
  and byProvider(rows, provider).every(r => r.provider == provider)
  and byStatus(rows, status).every(r => r.status == status)
```

## Story: Reconcile usage by API key

> As a developer, I want a bearer-key usage lookup and export over a bounded
> window, so that I can reconcile metered requests against their ledger
> settlement without a browser session.

### Bearer usage visibility follows the key's resource boundary

A project-scoped key reads only rows for its project. A workspace key reads
the same rows the key owner's console can read: rows charged to that wallet
plus rows in projects where that wallet is currently a member. Public rows
omit wallet addresses. Key, project and status filters only narrow that
visible set.

```quint
pure val walletValues = Set("w1", "w2")
pure val teamProjectsValues = Set(Set()).union(Set(Set("p1")))

pure def keyVisibleRows(rows: List[Row], wallet: str, project: str, teamProjects: Set[str]): List[Row] =
  if (project != "") rows.select(r => r.project == project)
  else visibleRows({ rows: rows }, wallet, teamProjects)

pure def lawProjectKeyStaysInProject(rows: List[Row], wallet: str, project: str, teamProjects: Set[str]): bool =
  project == "" or keyVisibleRows(rows, wallet, project, teamProjects).every(r => r.project == project)

pure def lawWorkspaceRowsStayVisible(rows: List[Row], wallet: str, teamProjects: Set[str]): bool =
  keyVisibleRows(rows, wallet, "", teamProjects).every(r => r.wallet == wallet or teamProjects.contains(r.project))
```

### Lookup windows are complete before pagination

`start_ms` is inclusive and `end_ms` is exclusive. The lookup totals count
every matching row in that half-open window before the cursor page is cut;
the export answers every matching row with no arbitrary row cap. Cursor
pagination is a read representation only: it never changes which rows match
the window.

```quint
pure val startValues = Set(0, 1000)
pure val endValues = Set(1000, 2000)

pure def window(rows: List[Row], start: int, end: int): List[Row] =
  rows.select(r => r.time >= start and r.time < end)

pure def lawWindowKeepsOnlyInside(rows: List[Row], start: int, end: int): bool =
  window(rows, start, end).every(r => r.time >= start and r.time < end)

pure def lawWindowTotalsCountEveryMatch(rows: List[Row], start: int, end: int): bool =
  totals(window(rows, start, end)).requests == window(rows, start, end).length()
```

### Settlement truth comes from the append-only ledger

Each public row carries the reserve, release, charge and refund entries
whose wallet and detail match the request reference, plus their sums. A row
does not become settled because its status says so; clients reconcile it
against those ledger facts. Window spend sums net ledger charges and held
credit sums outstanding ledger reserves across matching rows, including any
rows whose usage status has not yet caught up with their settlement.

```quint
import ledger as Ledger from "./billing/ledger"

type SettlementTotals = { reserved: int, released: int, charged: int, refunded: int, held: int, netCharged: int }

pure val entriesValues = Set(List()).union(Set(List(
  { wallet: "w1", kind: Ledger::Reserve, detail: "r1", amount: 100 },
  { wallet: "w1", kind: Ledger::Release, detail: "r1", amount: 100 },
  { wallet: "w1", kind: Ledger::Charge, detail: "r1", amount: 90 })))

pure def settlementEntries(row: Row, entries: List[Ledger::Entry]): List[Ledger::Entry] =
  entries.select(e =>
    e.wallet == row.wallet and e.detail == row.id
    and (e.kind == Ledger::Reserve or e.kind == Ledger::Release or e.kind == Ledger::Charge or e.kind == Ledger::Refund))

pure def settlementKindSum(entries: List[Ledger::Entry], kind: Ledger::EntryKind): int =
  entries.foldl(0, (sum, e) => if (e.kind == kind) sum + e.amount else sum)

pure def settlementTotals(row: Row, entries: List[Ledger::Entry]): SettlementTotals = {
  val facts = settlementEntries(row, entries)
  val reserved = settlementKindSum(facts, Ledger::Reserve)
  val released = settlementKindSum(facts, Ledger::Release)
  val charged = settlementKindSum(facts, Ledger::Charge)
  val refunded = settlementKindSum(facts, Ledger::Refund)
  { reserved: reserved, released: released, charged: charged, refunded: refunded, held: reserved - released, netCharged: charged - refunded }
}

type SettlementWindowTotals = { held: int, netCharged: int }

pure def settlementWindowTotals(settlements: List[SettlementTotals]): SettlementWindowTotals =
  settlements.foldl({ held: 0, netCharged: 0 }, (sum, settlement) =>
    { held: sum.held + settlement.held, netCharged: sum.netCharged + settlement.netCharged })

pure def lawSettlementEntriesMatchRows(rows: List[Row], entries: List[Ledger::Entry]): bool =
  rows.every(row => settlementEntries(row, entries).every(e => e.wallet == row.wallet and e.detail == row.id))
```
