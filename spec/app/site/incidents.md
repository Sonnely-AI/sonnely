# Incident history

The public incident timeline: operator-reviewed incidents, each with the
status updates an operator chose to publish. The live status board owns probe
results; this machine owns only the durable incident record the site renders.

## Domain

### An incident is a titled sequence of public updates

Each update carries the time it was published, the incident's status at that
moment, and the public status text. Times are milliseconds since the Unix
epoch.

```quint
type IncidentStatus = Investigating | Identified | Monitoring | Resolved

type IncidentUpdate = { at: int, status: IncidentStatus, text: str }

type Incident = { id: str, title: str, startedAt: int, updates: List[IncidentUpdate] }

type IncidentHistory = { incidents: List[Incident] }

pure val initial: IncidentHistory = { incidents: List() }

pure def incidentWith(s: IncidentHistory, id: str): List[Incident] =
  s.incidents.select(i => i.id == id)

pure def latestOf(i: Incident): IncidentUpdate =
  i.updates.foldl({ at: 0, status: Investigating, text: "" }, (latest, update) => update)

pure val idValues = Set("", "incident-a", "incident-b")
pure val titleValues = Set("", "Provider routing degraded")
pure val textValues = Set("", "Investigating elevated inference errors.")
pure val atValues = Set(0, 1, 10)
```

## Story: Publish operator-reviewed incidents

> As a visitor, I want to read the incidents operators have chosen to publish,
> so that I can understand current and past service disruption without asking
> support.
> As an operator, I want to open an incident and append status updates, so
> that the public record stays deliberate and durable.

### An incident opens once with a title and first update

Opening requires a unique nonempty id, a nonempty title, nonempty public
text, and a nonnegative publication time. The first update is always
`Investigating` at the incident's start time.

```quint
pure def canOpenIncident(s: IncidentHistory, id: str, title: str, text: str, at: int): bool =
  id != "" and title != "" and text != "" and at >= 0 and incidentWith(s, id).length() == 0

pure def openIncident(s: IncidentHistory, id: str, title: str, text: str, at: int): IncidentHistory =
  { incidents: s.incidents.append({
      id: id, title: title, startedAt: at,
      updates: List({ at: at, status: Investigating, text: text }),
    }) }
```

### Updates append in time order and a resolved incident stays closed

An update names an open incident, carries nonempty public text, and is not
older than the incident's latest update. Once `Resolved` is published, no
further update can be appended.

```quint
pure def canUpdateIncident(s: IncidentHistory, id: str, status: IncidentStatus, text: str, at: int): bool =
  val found = incidentWith(s, id)
  found.length() == 1 and text != "" and at >= 0 and
    latestOf(found.head()).status != Resolved and at >= latestOf(found.head()).at

pure def updateIncident(s: IncidentHistory, id: str, status: IncidentStatus, text: str, at: int): IncidentHistory =
  { incidents: s.incidents.listMap(i =>
      if (i.id == id) { ...i, updates: i.updates.append({ at: at, status: status, text: text }) } else i) }
```

### An incident can be resolved

```quint
pure def sometimesResolved(s: IncidentHistory): bool =
  s.incidents.some(i => latestOf(i).status == Resolved)
```

```quint
pure val eval_witness_sometimesResolved =
  (("openIncident", "incident-a", "Provider routing degraded", "Investigating elevated inference errors.", 0),
   ("updateIncident", "incident-a", Resolved, "Routing recovered and errors stopped.", 1))
```
