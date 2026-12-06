# Batch jobs

A batch is a resumable, server-owned list of chat rows. A bearer client or
the console creates one job per wallet through `/api/sonnely/batch`, then
sends one row at a time to `/api/sonnely/batch/chat` with the job's
`Idempotency-Key` (`batch:<job id>:<row index>`). The server begins and
settles the row in this job before answering. Browser and device checkpoints
are client progress and resume evidence only, never the batch's source of
truth. A row sent twice asks for review rather than a second charge.

## Domain

### A batch job and its rows

One job per wallet at a time. Each row is identified by its `custom_id` from
the input file and moves through `Queued`, `Sending`, `Interrupted`, then
one of the terminal verdicts `Succeeded`, `Failed` or `Review`.
`Blocked` is a retryable workspace refusal (sign-in, budget or limit); `Review` means
the gateway may already hold the request and its settlement must be checked
before resending. `inFlight` and `attempt` identify the current send, and
each row keeps its latest request reference when one is known. Older stored
jobs may need their previous credential references checked before sending.

```quint
type RowStatus = Queued | Sending | Interrupted | Succeeded | Failed | Blocked | Review

type Origin = Current | LegacyConsole | LegacyGateway

type BatchRow = { customId: str, status: RowStatus, reference: str }

type Job = { id: str, filename: str, createdAt: int, lastSentAt: int, inFlight: str, attempt: str, origin: Origin, rows: List[BatchRow] }

type Batch = Empty | Running({ job: Job })

pure val initial: Batch = Empty

pure def terminal(s: RowStatus): bool =
  s == Succeeded or s == Failed or s == Review

pure def resolution(s: RowStatus): bool =
  terminal(s) or s == Blocked

pure def jobId(b: Batch): str =
  match b { | Empty => "" | Running(j) => j.job.id }

pure def rows(b: Batch): List[BatchRow] =
  match b { | Empty => List() | Running(j) => j.job.rows }

pure def inFlight(b: Batch): str =
  match b { | Empty => "" | Running(j) => j.job.inFlight }

pure def matchesAttempt(b: Batch, id: str, customId: str, attempt: str): bool =
  match b { | Empty => false | Running(j) =>
    attempt != "" and j.job.id == id and j.job.inFlight == customId and j.job.attempt == attempt }
```

### Values the checks sample

```quint
pure val idValues = Set("batch_alpha", "batch_beta")

pure val filenameValues = Set("jobs.jsonl", "nightly.jsonl")

pure val customIdValues = Set("row-1", "row-2", "row-3")

pure val customIdsValues = Set(List("row-1"), List("row-1", "row-2"), List("row-1", "row-1"), List())

pure val createdAtValues = Set(0, 1, 5000)

pure val atValues = Set(0, 1, 6000)

pure val attemptValues = Set("", "attempt-one", "attempt-two")

pure val referenceValues = Set("", "request-one", "request-two")

pure val verdictValues = Set(Succeeded, Failed, Blocked, Review)
```

## Story: Run a resumable batch

> As a workspace member, I want to upload a list of chat requests and send
> them one at a time, so that a batch survives a closed tab and a repeated
> row is never sent twice.

### A new batch starts all of its rows queued

A different job id may replace the current job. Creating with the current
id cannot clear it or start its rows over. A `custom_id` repeated in the file
keeps its first row, and an empty `custom_id` is refused.

```quint
pure def canCreate(b: Batch, id: str, customIds: List[str]): bool =
  id != "" and jobId(b) != id and customIds.length() >= 1 and customIds.length() <= 200 and
  customIds.every((c) => c != "")

pure def create(b: Batch, id: str, filename: str, customIds: List[str], createdAt: int): Batch =
  val rs = customIds.foldl(
    List(),
    (acc, c) => if (acc.some((r) => r.customId == c)) acc else acc.concat(List({ customId: c, status: Queued, reference: "" }))
  )
  Running({ job: {
    id: id,
    filename: filename,
    createdAt: createdAt,
    lastSentAt: -1,
    inFlight: "",
    attempt: "",
    origin: Current,
    rows: rs
  } })
```

### Rows are sent one at a time

A queued, interrupted or blocked row may be sent next if no row is in flight.
The server records a fresh attempt and the chosen request reference before
inference starts. It checks known legacy credential references before sending
under the current wallet reference.

```quint
pure def canBegin(b: Batch, id: str, customId: str, at: int, attempt: str, reference: str): bool =
  jobId(b) == id and at >= 0 and attempt != "" and reference != "" and
  inFlight(b) == "" and
  rows(b).some((r) => r.customId == customId and (r.status == Queued or r.status == Interrupted or r.status == Blocked))

pure def begin(b: Batch, id: str, customId: str, at: int, attempt: str, reference: str): Batch =
  match b {
  | Empty => b
  | Running(j) =>
      Running({ job: { ...j.job, inFlight: customId, attempt: attempt, lastSentAt: at,
        rows: j.job.rows.listMap((r) => if (r.customId == customId) { ...r, status: Sending, reference: reference } else r) } })
  }
```

### A sent row reaches a verdict

The gateway resolves a row only while the job, row and attempt still match
the send that produced the outcome. A late response cannot change a newer
attempt or a replacement job.

```quint
pure def canResolve(b: Batch, id: str, customId: str, attempt: str, verdict: RowStatus): bool =
  resolution(verdict) and
  matchesAttempt(b, id, customId, attempt) and
  rows(b).some((r) => r.customId == customId and r.status == Sending)

pure def resolve(b: Batch, id: str, customId: str, attempt: str, verdict: RowStatus): Batch =
  match b {
  | Empty => b
  | Running(j) => Running({ job: { ...j.job, inFlight: "", attempt: "", rows: j.job.rows.listMap((r) => if (r.customId == customId) { ...r, status: verdict } else r) } })
  }
```

### A row in flight can be interrupted and sent again

An explicit interrupt leaves the row `Interrupted` and resumable. After a
restart or disconnected sender, a retry checks the exact prior attempt under
the server's dispatch lock. A live send stays in flight and a previous
request with durable effects goes to `Review`. A claim with unresolved
recovery can be checked again once recovery runs. Only a row whose former
request has no effects may be sent again. Old gateway jobs may have used an
alternate checkpoint spelling. If the server cannot rule out an earlier
reservation, it asks for the original key or a review before dispatching.

```quint
pure def canInterrupt(b: Batch, id: str, customId: str, attempt: str): bool =
  matchesAttempt(b, id, customId, attempt) and
  rows(b).some((r) => r.customId == customId and r.status == Sending)

pure def interrupt(b: Batch, id: str, customId: str, attempt: str): Batch =
  match b {
  | Empty => b
  | Running(j) => Running({ job: { ...j.job, inFlight: "", attempt: "", rows: j.job.rows.listMap((r) => if (r.customId == customId) { ...r, status: Interrupted } else r) } })
  }
```

### Clearing removes the stored job

A clear names the job the caller selected. The transition checks that it
still names the current job before clearing it.

```quint
pure def canClear(b: Batch, id: str): bool = b != Empty and jobId(b) == id

pure def clear(b: Batch, id: str): Batch = Empty
```

### A job holds between one and two hundred rows

```quint
pure def alwaysBoundedRows(b: Batch): bool =
  match b { | Empty => true | Running(j) => j.job.rows.length() >= 1 and j.job.rows.length() <= 200 }
```

### No row carries an empty custom_id

```quint
pure def alwaysNonemptyIds(b: Batch): bool =
  match b { | Empty => true | Running(j) => j.job.rows.every((r) => r.customId != "") }
```

### Every custom_id in a job is unique

Two rows that carry the same `custom_id` carry the same status — a
`custom_id` names exactly one row.

```quint
pure def alwaysUniqueCustomIds(b: Batch): bool =
  rows(b).every((x) => rows(b).every((y) => x.customId != y.customId or x.status == y.status))
```

### The remembered row is the only one in flight

A row is `Sending` exactly when it is the remembered in-flight row, and
`inFlight` is empty exactly when no row is being sent.

```quint
pure def alwaysSingleFlight(b: Batch): bool =
  match b {
  | Empty => true
  | Running(j) =>
      j.job.rows.every((r) => (r.status == Sending) iff (j.job.inFlight != "" and r.customId == j.job.inFlight))
  }
```

### A terminal row never moves

While the same job stays open, a row that reached `Succeeded`, `Failed` or
`Review` keeps its verdict — it is never sent again.

```quint
pure def stepTerminalRowsStay(before: Batch, after: Batch): bool =
  match before {
  | Empty => true
  | Running(j) => match after {
    | Empty => true
    | Running(k) =>
      k.job.id != j.job.id or
      j.job.rows.every((x) => k.job.rows.every((y) => y.customId != x.customId or not(terminal(x.status)) or y.status == x.status))
    }
  }
```

### Rows are never added to or removed from an open job

While the same job stays open it keeps its rows, one `custom_id` apiece;
only row progress and request references change.

```quint
pure def stepRowsAreStable(before: Batch, after: Batch): bool =
  match before {
  | Empty => true
  | Running(j) => match after {
    | Empty => true
    | Running(k) =>
      k.job.id != j.job.id or
      (j.job.rows.length() == k.job.rows.length() and
       j.job.rows.every((x) => k.job.rows.some((y) => y.customId == x.customId)))
    }
  }
```

### An interrupted or blocked row can be sent again

```quint
pure def lawInterruptedResends(b: Batch, customId: str, at: int, attempt: str, reference: str): bool =
  at < 0 or attempt == "" or reference == "" or
  not(rows(b).some((r) => r.customId == customId and (r.status == Interrupted or r.status == Blocked)) and inFlight(b) == "") or
  canBegin(b, jobId(b), customId, at, attempt, reference)
```

### Every row of a batch can settle

```quint
pure def sometimesAllSettled(b: Batch): bool =
  match b { | Empty => false | Running(j) => j.job.rows.every((r) => terminal(r.status)) }
```

### A row can be interrupted

```quint
pure def sometimesInterrupted(b: Batch): bool =
  rows(b).some((r) => r.status == Interrupted)
```

### A row can land in review

```quint
pure def sometimesReview(b: Batch): bool =
  rows(b).some((r) => r.status == Review)
```
