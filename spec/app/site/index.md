# Site

The public pages and what is on them: home, the product pages, the journal,
status, privacy, terms, verify and contact. Most of the site is prose; the
status board is the one thing on it that has a life cycle: the app probes
its dependencies and reports what it finds, and the board shows the latest
report. Operator-reviewed incident history has its own durable lifecycle in
[Incident history](./incidents.md).

## Domain

### A probe watches one dependency

Each provider route is probed; a probe is `Pending` until its first answer,
then `Ok` or `Down`, or `Disabled` when the provider is not configured.

```quint
type ProbeState = Pending | Ok | Down | Disabled

type Probe = { provider: str, label: str, state: ProbeState }
```

### A report is one health check

The health check reports the account store, mainnet payment configuration,
and inference probes. The board combines these with the recovery worker's
latest observation.

```quint
type Checks = { accountUp: bool, mainnetUp: bool, probes: List[Probe] }
type Report = { accountUp: bool, mainnetUp: bool, probes: List[Probe], recovery: ProbeState }
```

### The board waits for its first report, then shows the latest

```quint
type Board = Waiting({ recovery: ProbeState }) | Live({ report: Report })

pure val initial: Board = Waiting({ recovery: Pending })
```

## Story: Check the service status

> As a visitor, I want to see whether the gateway and its providers are up,
> so that I know whether a problem is mine or the service's.

### A report counts only when every probe names what it watches

```quint
pure def wellFormed(found: Checks): bool = found.probes.every(p => p.provider != "" and p.label != "")

pure def canReport(b: Board, found: Checks): bool = wellFormed(found)

pure def report(b: Board, found: Checks): Board =
  Live({ report: {
    accountUp: found.accountUp, mainnetUp: found.mainnetUp, probes: found.probes, recovery: recoveryOf(b)
  } })
```

### The board only ever waits or stands on a report

The board stays in its first-report waiting state until a health check
arrives. A recovery observation cannot start or erase the health report.

```quint
pure def stepOnlyALiveReportStands(before: Board, via: str, after: Board): bool =
  if (via == "report") (match after { | Live(_) => true | Waiting(_) => false })
  else (match before {
    | Live(_) => match after { | Live(_) => true | Waiting(_) => false }
    | Waiting(_) => match after { | Live(_) => false | Waiting(_) => true }
  })
```

### The recovery worker owns its readiness

Each server starts with recovery pending. A worker scan verifies the
configured Solana network and checks the deposits that are due. A
completed scan, including an empty one, reports running. A failed scan
reports unavailable until a successful one. A deployment without mainnet
billing reports disabled. Refreshing the other checks keeps the worker's
last observation.

```quint
pure def recoveryOf(b: Board): ProbeState =
  match b { | Waiting(x) => x.recovery | Live(x) => x.report.recovery }

pure def canObserveRecovery(b: Board, observed: ProbeState): bool =
  observed != Pending and observed != recoveryOf(b)

pure def observeRecovery(b: Board, observed: ProbeState): Board =
  match b {
    | Waiting(_) => Waiting({ recovery: observed })
    | Live(x) => Live({ report: { ...x.report, recovery: observed } })
  }

pure def stepOnlyWorkerUpdatesRecovery(before: Board, via: str, after: Board): bool =
  via == "observeRecovery" or recoveryOf(before) == recoveryOf(after)

pure def sometimesRecoveryRuns(b: Board): bool = recoveryOf(b) == Ok
pure def sometimesRecoveryFails(b: Board): bool = recoveryOf(b) == Down
pure def sometimesRecoveryDisabled(b: Board): bool = recoveryOf(b) == Disabled

pure val observedValues = Set(Pending, Ok, Down, Disabled)
pure val rValues = observedValues.map(recovery => {
  accountUp: true, mainnetUp: true,
  probes: List({ provider: "near-ai", label: "NEAR AI", state: Ok }),
  recovery: recovery,
})
```

### Routing is up when every configured probe is ok or disabled

```quint
pure def routingUp(r: Report): bool = r.probes.every(p => p.state == Ok or p.state == Disabled)
```

### The board is healthy only when every check is up

```quint
type Overall = Healthy | Degraded

pure def overall(r: Report): Overall =
  if (r.accountUp and r.mainnetUp and r.recovery == Ok and routingUp(r)) Healthy else Degraded

pure def lawHealthyNeedsEveryCheck(r: Report): bool =
  (overall(r) == Healthy) implies (r.accountUp and r.mainnetUp and r.recovery == Ok and routingUp(r))
```

### A report can come in

```quint
pure def sometimesLive(b: Board): bool = match b { | Live(_) => true | Waiting(_) => false }
```

```quint
pure val foundValues = Set(
  {
    accountUp: true, mainnetUp: true,
    probes: List({ provider: "near-ai", label: "NEAR AI", state: Ok }),
  },
  {
    accountUp: true, mainnetUp: false,
    probes: List({ provider: "phala", label: "Phala", state: Down }),
  },
  {
    accountUp: true, mainnetUp: true,
    probes: List({ provider: "tinfoil", label: "", state: Pending }),
  },
)
```
