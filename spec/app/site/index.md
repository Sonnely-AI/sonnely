# Site

The public pages and what is on them: home, the product pages, the journal,
status, privacy, terms, verify and contact. The status board shows the latest
checks and incidents published from the Admin workspace. Each server starts
with fresh probe state and loads existing incident history from durable
storage.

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
type StatusBoard = Waiting({ recovery: ProbeState }) | Live({ report: Report })

type Board = { status: StatusBoard, history: IncidentHistory }

pure val initial: Board = { status: Waiting({ recovery: Pending }), history: { incidents: List() } }
```

### An incident is a titled sequence of public updates

Public incident history is a separate part of the status board. Each update
carries the time it was published, the incident's status at that moment, and the
public status text. Times are milliseconds since the Unix epoch.

```quint
type IncidentStatus = Investigating | Identified | Monitoring | Resolved

type IncidentUpdate = { at: int, status: IncidentStatus, text: str }

type Incident = { id: str, title: str, startedAt: int, updates: List[IncidentUpdate] }

type IncidentHistory = { incidents: List[Incident] }

pure def incidentWith(s: IncidentHistory, id: str): List[Incident] =
  s.incidents.select(i => i.id == id)

pure def latestOf(i: Incident): IncidentUpdate =
  i.updates.foldl({ at: 0, status: Investigating, text: "" }, (latest, update) => update)

pure val idValues = Set("", "incident-a", "incident-b")
pure val titleValues = Set("", "Provider routing degraded")
pure val textValues = Set("", "Investigating elevated inference errors.")
pure val atValues = Set(0, 1, 10)
```

## Story: Check the service status

> As a visitor, I want to see whether the gateway and its providers are up,
> so that I know whether a problem is mine or the service's.

### A report counts only when every probe names what it watches

```quint
pure def wellFormed(found: Checks): bool = found.probes.every(p => p.provider != "" and p.label != "")

pure def canReport(b: Board, found: Checks): bool = wellFormed(found)

pure def report(b: Board, found: Checks): Board =
  { ...b, status: Live({ report: {
    accountUp: found.accountUp, mainnetUp: found.mainnetUp, probes: found.probes, recovery: recoveryOf(b)
  } }) }
```

### The board only ever waits or stands on a report

The board stays in its first-report waiting state until a health check
arrives. A recovery observation cannot start or erase the health report.

```quint
pure def liveStatus(b: Board): bool =
  val status = b.status
  match status { | Live(_) => true | Waiting(_) => false }

pure def stepOnlyALiveReportStands(before: Board, via: str, after: Board): bool =
  if (via == "report") liveStatus(after)
  else liveStatus(before) == liveStatus(after)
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
  val status = b.status
  match status { | Waiting(x) => x.recovery | Live(x) => x.report.recovery }

pure def canObserveRecovery(b: Board, observed: ProbeState): bool =
  observed != Pending and observed != recoveryOf(b)

pure def observeRecovery(b: Board, observed: ProbeState): Board =
  val previous = b.status
  val status = match previous {
    | Waiting(_) => Waiting({ recovery: observed })
    | Live(x) => Live({ report: { ...x.report, recovery: observed } })
  }
  { ...b, status: status }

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
pure def sometimesLive(b: Board): bool = liveStatus(b)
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

## Story: Publish operator-reviewed incidents

> As a visitor, I want to read the incidents operators have chosen to publish,
> so that I can understand current and past service disruption without asking
> support.
> As an admin operator, I want to open an incident and append status updates, so
> that the public record stays deliberate and durable.

### An incident opens once with a title and first update

Opening requires a unique nonempty id, a nonempty title, nonempty public
text, and a nonnegative publication time. The first update is always
`Investigating` at the incident's start time.

```quint
pure def canOpenIncident(b: Board, id: str, title: str, text: str, at: int): bool =
  id != "" and title != "" and text != "" and at >= 0 and incidentWith(b.history, id).length() == 0

pure def openIncident(b: Board, id: str, title: str, text: str, at: int): Board =
  { ...b, history: { incidents: b.history.incidents.append({
      id: id, title: title, startedAt: at,
      updates: List({ at: at, status: Investigating, text: text }),
    }) } }
```

### Updates append in time order and a resolved incident stays closed

An update names an open incident, carries nonempty public text, and is not
older than the incident's latest update. Once `Resolved` is published, no
further update can be appended.

```quint
pure def canUpdateIncident(b: Board, id: str, status: IncidentStatus, text: str, at: int): bool =
  val found = incidentWith(b.history, id)
  found.length() == 1 and text != "" and at >= 0 and
    latestOf(found.head()).status != Resolved and at >= latestOf(found.head()).at

pure def updateIncident(b: Board, id: str, status: IncidentStatus, text: str, at: int): Board =
  { ...b, history: { incidents: b.history.incidents.listMap(i =>
      if (i.id == id) { ...i, updates: i.updates.append({ at: at, status: status, text: text }) } else i) } }
```

### Publishing incidents and reporting checks change their own states

Publishing an incident or update keeps the current probe report. Probe and
recovery updates leave the published incident history intact.

```quint
pure def stepChecksAndIncidentsAreIndependent(before: Board, via: str, after: Board): bool =
  if (via == "openIncident" or via == "updateIncident") before.status == after.status
  else before.history == after.history
```

### An incident can be resolved

```quint
pure def sometimesResolved(b: Board): bool =
  b.history.incidents.some(i => latestOf(i).status == Resolved)
```

```quint
pure val eval_witness_sometimesResolved =
  (("openIncident", "incident-a", "Provider routing degraded", "Investigating elevated inference errors.", 0),
   ("updateIncident", "incident-a", Resolved, "Routing recovered and errors stopped.", 1))
```
