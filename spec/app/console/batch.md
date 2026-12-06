# Batch

The console's view of a server-owned JSONL batch. The canonical job and every
row status live in the wallet's [gateway batch machine](../gateway/batch.md);
this module is a contract, not a machine. Browser storage holds only the
client artifacts and progress evidence the gateway does not retain: input
bodies, responses the device saw, and enough checkpoint data to match those
artifacts to the server job. It is never a second batch owner and never
overrules the server.

## Domain

### The gateway owns row state

The console imports the gateway batch vocabulary instead of defining a
parallel lifecycle.

```quint
import gatewayBatch as ServerBatch from "../gateway/batch"
```

### A browser checkpoint matches one server job exactly

A checkpoint may be used only when its row custom ids are in the same order
as the server job's rows. A missing, truncated, reordered or renamed row
makes the checkpoint stale evidence, not input to a runner.

```quint
pure def sameRowOrder(serverRows: List[ServerBatch::BatchRow], checkpointIds: List[str]): bool =
  serverRows.listMap((row) => row.customId) == checkpointIds
```

### Retryable rows are the rows the server can begin

Queued, interrupted and blocked rows can begin when the server has nothing
else in flight. An explicit retry of an interrupted or sending row asks the
gateway to check whether it can be recovered. This check cannot start a new
send while the old attempt is live. Completed, failed and reviewed rows
cannot be started again from the console.

```quint
pure def retryable(status: ServerBatch::RowStatus): bool =
  status == ServerBatch::Queued or status == ServerBatch::Interrupted or status == ServerBatch::Blocked

pure def recoverable(status: ServerBatch::RowStatus): bool =
  status == ServerBatch::Interrupted or status == ServerBatch::Sending
```

## Story: Resume a batch on this device

> As a workspace owner, I want this browser to resume only the server job
> it still matches, so that another device or bearer client cannot fork my
> batch into a second truth.

### The runner reads the server before touching local evidence

Before running, the console loads the wallet's server job and compares it
with the browser checkpoint. The server job supplies row order and status;
the checkpoint supplies only the artifacts stored on this device.

```quint
pure def checkpointUsable(jobId: str, serverRows: List[ServerBatch::BatchRow], checkpointJobId: str, checkpointIds: List[str]): bool =
  jobId == checkpointJobId and sameRowOrder(serverRows, checkpointIds)
```
