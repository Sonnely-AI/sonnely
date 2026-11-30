// spec/app/console/batch.md, "Story: Prepare and run a batch"
import { Effect } from "effect";
import { batchEndpoint, batchExport, batchMachine, keyShape, resetInFlight, type BatchIssue, type BatchJob, type BatchRow } from "./batch-data.ts";
import { clearBatch as clearSavedBatch, importBatch as importSavedBatch, readBatch, runBatch, type Update } from "./batch-workflow.vibe";
import { ArrowUpRight, Download, Files, KeyRound, Pause, Play, RefreshCw, Upload } from "lucide-react";
import { Suspense, use, useCallback, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Select, Alert, Button, Card, Input, Label, Progress } from "@repo/ui";
import type { Batch, Event as BatchEvent } from "../../../../gen/app__console__batch.ts";
import { useRemote, type Remote } from "../../remote.ts";
import { useWorkspaceSession } from "./frame.tsx";
import { WorkspaceHeading, creditBalance } from "./bits.tsx";
import { providerNames } from "./logs-shared.tsx";

const statusLabels = {
  queued: "Queued",
  sending: "In progress or interrupted",
  succeeded: "Completed",
  failed: "Rejected",
  blocked: "Blocked",
  interrupted: "Interrupted",
  review: "Check request logs",
} as const;
const machineRowStatus = {
  Queued: "queued",
  Sending: "sending",
  Succeeded: "succeeded",
  Failed: "failed",
  Blocked: "blocked",
  Interrupted: "interrupted",
  Review: "review",
} as const;

const example = {
  custom_id: "summary-001",
  method: "POST",
  url: batchEndpoint,
  body: {
    model: "deepseek-ai/DeepSeek-V4.1-Flash-1017",
    messages: [{ role: "user", content: "Summarize this note in one sentence." }],
    max_tokens: 128,
  },
};

function downloadFile(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/x-ndjson" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

const batchActionsClass = "flex flex-wrap items-center gap-2 [&>:is(button,a)]:min-h-11 [&>:is(button,a)]:max-w-full [&>:is(button,a)]:whitespace-normal";

type BatchBoot = { job: BatchJob | undefined; error: string };

function rememberBatch(wallet: string, job: BatchJob | undefined, error = "") {
  const reading = batchReads.get(wallet);
  if (reading) {
    reading.boot.job = job ? resetInFlight(job) : undefined;
    reading.boot.error = error;
  }
}

function workMessage(error: unknown) {
  return error instanceof Error ? error.message : "Batch could not continue.";
}

/**
 * @model spec/app/console/batch.md
 * @design packages/design-system/design.md#layout-and-effects
 */
export function BatchSection() {
  const session = useWorkspaceSession();
  const machine = useRemote(batchMachine);
  const wallet = session.state?.tag === "SignedIn" ? session.state.wallet : undefined;
  if (!wallet) {
    return (
      <div data-batch-part="root" className="grid min-w-0 gap-4.5 [@media(width<=720px)]:pb-7">
        <WorkspaceHeading icon={Files} title="Batch" description="Run a JSONL file through private inference and save the results on this device.">
          <Button asChild variant="outline">
            <a href="/docs/batch">Batch guide <ArrowUpRight size={15} aria-hidden="true" /></a>
          </Button>
        </WorkspaceHeading>
        <Card asChild>
          <section><p>Sign in with a Solana wallet to open Batch.</p></section>
        </Card>
      </div>
    );
  }
  return (
    <Suspense fallback={null}>
      <BatchWorkspace key={wallet} wallet={wallet} machine={machine} />
    </Suspense>
  );
}

const batchReads = new Map<string, { promise: Promise<BatchBoot>; boot: BatchBoot }>();

function readBoot(wallet: string) {
  let reading = batchReads.get(wallet);
  if (!reading) {
    const boot: BatchBoot = { job: undefined, error: "" };
    const promise = Effect.runPromise(readBatch(wallet))
      .then((job) => {
        boot.job = job ? resetInFlight(job) : undefined;
        return boot;
      })
      .catch((failure) => {
        boot.error = workMessage(failure);
        return boot;
      });
    reading = { promise, boot };
    batchReads.set(wallet, reading);
  }
  return reading.promise;
}

function BatchWorkspace({ wallet, machine }: { wallet: string; machine: Remote<Batch> }) {
  return <BatchWorkspaceLoaded boot={use(readBoot(wallet))} wallet={wallet} machine={machine} />;
}

type BatchOperation = "importing" | "running" | "clearing";
type BatchActivity = BatchOperation | "idle";
type BatchScope = "all" | "remaining" | "attention" | "completed";
type BatchIssues = { count: number; lines: BatchIssue[] };
type BatchRowEntry = { row: BatchRow; index: number };

type BatchViewState = {
  saved: BatchJob | undefined;
  ready: boolean;
  activity: BatchActivity;
  busy: boolean;
  pausing: boolean;
  confirmClear: boolean;
  message: string;
  error: string;
  machineError: string | undefined;
  machineReady: boolean;
  issues: BatchIssues | undefined;
  scope: BatchScope;
  inferenceKeyReady: boolean;
  keyDraft: string;
  keyError: string;
  rows: BatchRow[];
  filtered: BatchRowEntry[];
  completed: number;
  processed: number;
  remaining: number;
  attention: number;
  estimate: number;
};

type BatchViewActions = {
  importBatch: (event: ChangeEvent<HTMLInputElement>) => Promise<void>;
  reload: () => Promise<void>;
  submitKey: (event: FormEvent<HTMLFormElement>) => void;
  forgetKey: () => void;
  run: (jobId: string, retryIndex?: number) => Promise<void>;
  clearBatch: (jobId: string) => Promise<void>;
  pause: () => void;
  setScope: (scope: BatchScope) => void;
  setConfirmClear: (confirm: boolean) => void;
  setKeyDraft: (keyDraft: string) => void;
  noteUploader: (node: HTMLInputElement | null) => void;
  noteSummary: (node: HTMLHeadingElement | null) => void;
};

function BatchWorkspaceView({ state, actions }: { state: BatchViewState; actions: BatchViewActions }) {
  const {
    saved,
    ready,
    activity,
    busy,
    pausing,
    confirmClear,
    message,
    error,
    machineError,
    machineReady,
    issues,
    scope,
    inferenceKeyReady,
    keyDraft,
    keyError,
    rows,
    filtered,
    completed,
    processed,
    remaining,
    attention,
    estimate,
  } = state;
  const {
    importBatch,
    reload,
    submitKey,
    forgetKey,
    run,
    clearBatch,
    pause,
    setScope,
    setConfirmClear,
    setKeyDraft,
    noteUploader,
    noteSummary,
  } = actions;

  return (
    <div data-batch-part="root" className="grid min-w-0 gap-4.5 [@media(width<=720px)]:pb-7">
      <WorkspaceHeading icon={Files} title="Batch" description="Run a JSONL file through private inference and save the results on this device.">
        <Button asChild variant="outline">
          <a href="/docs/batch">Batch guide <ArrowUpRight size={15} aria-hidden="true" /></a>
        </Button>
      </WorkspaceHeading>
      <p aria-live="polite" data-batch-part="message" className="m-0 text-sm not-empty:my-2">{message}</p>
      {error && <Alert variant="destructive">{error}</Alert>}
      {machineError && <Alert variant="destructive">The batch machine reported: {machineError}</Alert>}
      {!saved ? (
        <Card asChild className="gap-4 p-4 md:p-6">
          <section aria-labelledby="batch-input-title">
            <div data-batch-part="section-heading" className="flex flex-wrap items-start justify-between gap-3.5">
              <div>
                <h2 id="batch-input-title" className="text-lg font-semibold">Prepare a batch</h2>
                <p className="text-sm text-muted-foreground">Upload up to 200 nonstreaming Chat Completions requests in one JSONL file, up to 4 MiB.</p>
              </div>
              <Button variant="outline" onClick={() => downloadFile("sonnely-batch-example.jsonl", JSON.stringify(example) + "\n")}>
                <Download size={16} aria-hidden="true" /> Download example
              </Button>
            </div>
            <Label data-batch-part="upload" className="relative flex min-h-19 cursor-pointer items-center gap-3 rounded-xl border border-dashed border-border p-3 hover:border-ring focus-within:border-ring [&>svg]:flex-none">
              <Upload size={18} aria-hidden="true" />
              <span data-batch-part="upload-copy" className="grid gap-0.5">
                <strong>Choose JSONL file</strong>
                <span className="text-sm text-muted-foreground">Each line needs a custom ID, endpoint, and request body.</span>
              </span>
              <Input ref={noteUploader} className="absolute inset-0 size-full min-w-0 cursor-pointer opacity-0" type="file" accept=".jsonl,.ndjson,application/x-ndjson" aria-label="Choose JSONL file" disabled={busy || !ready || !machineReady} onChange={(event) => void importBatch(event)} />
            </Label>
            {issues && (
              <Alert variant="destructive" data-batch-part="issues" className="[overflow-wrap:anywhere] grid gap-1.5">
                <strong>Found {issues.count} {issues.count === 1 ? "issue" : "issues"} in this file.</strong>
                <ul className="m-0 ps-5">{issues.lines.map((issue) => <li key={issue.line}>{issue.line ? "Line " + issue.line + " · " : ""}{issue.detail}</li>)}</ul>
                {issues.count > issues.lines.length && <p>Showing the first {issues.lines.length} issues.</p>}
              </Alert>
            )}
            {!ready && !error && <p role="status" className="text-sm text-muted-foreground">Opening this device’s batch storage…</p>}
            {!ready && error && <Button variant="outline" onClick={() => void reload()}>Retry local storage</Button>}
          </section>
        </Card>
      ) : (
        <>
          <Card asChild className="gap-4 p-4 md:p-6">
            <section aria-labelledby="batch-key-title">
              <div data-batch-part="section-heading" className="flex flex-wrap items-start justify-between gap-3.5">
                <div>
                  <h2 id="batch-key-title" className="text-lg font-semibold">Inference key</h2>
                  <p className="text-sm text-muted-foreground">
                    Batch rows authenticate with one of your workspace inference keys. The key you paste stays in this tab’s memory only: it is never
                    saved to this device or sent anywhere but the batch endpoint.
                  </p>
                </div>
              </div>
              {inferenceKeyReady ? (
                <div data-batch-part="key-ready" className="flex flex-wrap items-center gap-2.5">
                  <p role="status" className="m-0 flex items-center gap-[7px] text-sm text-ok"><KeyRound size={15} aria-hidden="true" /> Key ready for this tab.</p>
                  <Button variant="outline" size="sm" disabled={busy} onClick={forgetKey}>Use a different key</Button>
                </div>
              ) : (
                <form data-batch-part="key-form" className="grid gap-2.5 max-w-140" onSubmit={submitKey}>
                  <Label htmlFor="batch-inference-key" className="grid gap-1 text-sm font-medium text-muted-foreground">
                    Workspace inference key
                  </Label>
                  <Input
                    id="batch-inference-key"
                    className="font-mono"
                    type="password"
                    name="inference-key"
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="sonnely_live_…"
                    minLength={32}
                    maxLength={100}
                    required
                    value={keyDraft}
                    invalid={keyError !== ""}
                    onChange={(event) => setKeyDraft(event.target.value)}
                  />
                  <div data-batch-part="actions" className={batchActionsClass}>
                    <Button type="submit">Use this key</Button>
                    <Button asChild variant="outline">
                      <a href="/console/keys">Create a key <ArrowUpRight size={14} aria-hidden="true" /></a>
                    </Button>
                  </div>
                  {keyError && <Alert variant="destructive">{keyError}</Alert>}
                </form>
              )}
            </section>
          </Card>
          <Card asChild className="gap-4 p-4 md:p-6">
            <section aria-labelledby="batch-summary-title">
              <div data-batch-part="section-heading" className="flex flex-wrap items-start justify-between gap-3.5">
                <div>
                  <h2 id="batch-summary-title" ref={noteSummary} tabIndex={-1} className="text-lg font-semibold">{saved.filename}</h2>
                  <p className="text-sm text-muted-foreground">This batch and its checkpoints are stored in this browser for your wallet.</p>
                </div>
                <div data-batch-part="actions" className={batchActionsClass}>
                  {activity === "running" ? (
                    <Button variant="outline" disabled={pausing} onClick={pause}>
                      <Pause size={16} aria-hidden="true" /> {pausing ? "Pausing…" : "Pause batch"}
                    </Button>
                  ) : (
                    <Button disabled={busy || !remaining || confirmClear || !inferenceKeyReady} title={inferenceKeyReady ? undefined : "Paste an inference key first"} onClick={() => void run(saved.id)}>
                      <Play size={16} aria-hidden="true" /> {rows.every((row) => row.status === "queued") ? "Run batch" : "Resume batch"}
                    </Button>
                  )}
                  <Button variant="outline" disabled={busy} onClick={() => void reload()}>
                    <RefreshCw size={16} aria-hidden="true" /> Refresh saved batch
                  </Button>
                </div>
              </div>
              <dl data-batch-part="stats" className="m-0 grid grid-cols-[repeat(auto-fit,minmax(min(100%,140px),1fr))] gap-2 [&>div]:rounded-xl [&>div]:border [&>div]:border-border [&>div]:p-2.5 [&_dd]:mt-[3px] [&_dd]:text-base [&_dd]:font-650 [&_dd]:tabular-nums [&_dt]:text-[0.82rem] [&_dt]:text-muted-foreground">
                <div><dt>Requests</dt><dd>{rows.length}</dd></div>
                <div><dt>Completed</dt><dd>{completed}</dd></div>
                <div><dt>Needs attention</dt><dd>{attention}</dd></div>
                <div><dt>Estimated max reservation</dt><dd>{creditBalance(estimate)}</dd></div>
              </dl>
              <Progress aria-label="Batch rows processed" max={rows.length} value={processed} />
              <p className="text-sm text-muted-foreground">Requests run one at a time at standard inference rates. Pausing lets the current request finish. Resume dispatches queued and blocked rows. Retry an interrupted row individually to keep its original checkpoint key.</p>
            </section>
          </Card>
          <Card asChild className="gap-4 p-4 md:p-6">
            <section aria-labelledby="batch-rows-title">
              <div data-batch-part="section-heading" className="flex flex-wrap items-start justify-between gap-3.5">
                <div>
                  <h2 id="batch-rows-title" className="text-lg font-semibold">Requests</h2>
                  <p className="text-sm text-muted-foreground">Filter by status or export the saved results and checkpoints.</p>
                </div>
                <label data-batch-part="filter" className="grid gap-1 text-[0.82rem] text-muted-foreground">
                  Show
                  <Select className="min-h-11" value={scope} onChange={(event) => setScope(event.target.value as typeof scope)}>
                    <option value="all">All requests</option>
                    <option value="remaining">Queued and blocked</option>
                    <option value="attention">Needs attention</option>
                    <option value="completed">Completed</option>
                  </Select>
                </label>
              </div>
              <div data-batch-part="rows" className="grid gap-1.5">
                {filtered.map(({ row, index }) => (
                  <article data-batch-part="row" className="grid grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,auto)] items-start gap-x-4 gap-y-2 border-t border-border py-2 [@media(width<=620px)]:grid-cols-1 [@media(width<=620px)]:[&>[data-batch-part=actions]:empty]:hidden" key={row.customId}>
                    <div data-batch-part="request-name" className="grid gap-[3px] [overflow-wrap:anywhere]">
                      <strong>{row.customId}</strong>
                      <span className="text-sm text-muted-foreground">{row.body.model} · {providerNames[row.body.provider.only[0]] ?? row.body.provider.only[0]}</span>
                    </div>
                    <div>
                      <span data-batch-part="badge" className="mb-1 inline-block rounded-pill border border-border px-2 py-[3px] text-[0.79rem] text-muted-foreground data-[status=succeeded]:border-ok/42 data-[status=succeeded]:bg-ok/9 data-[status=succeeded]:text-ok data-[status=failed]:border-destructive/42 data-[status=failed]:bg-destructive/9 data-[status=failed]:text-destructive [&:is([data-status=blocked],[data-status=interrupted])]:border-warn/48 [&:is([data-status=blocked],[data-status=interrupted])]:bg-warn/10 [&:is([data-status=blocked],[data-status=interrupted])]:text-warn [&:is([data-status=review],[data-status=sending])]:border-info/42 [&:is([data-status=review],[data-status=sending])]:bg-info/9 [&:is([data-status=review],[data-status=sending])]:text-info" data-status={row.status}>{row.status === "sending" && activity === "running" ? "In progress" : statusLabels[row.status]}</span>
                      {row.detail && <p className="mt-1 text-sm text-muted-foreground">{row.detail}</p>}
                    </div>
                    <div data-batch-part="actions" className={batchActionsClass}>
                      {row.reference && (
                        <a className="inline-flex items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline" href={"/console/logs?request=" + encodeURIComponent(row.reference)}>
                          Request details <ArrowUpRight size={14} aria-hidden="true" />
                        </a>
                      )}
                      {(row.status === "interrupted" || row.status === "sending") && activity !== "running" && (
                        <Button variant="outline" size="sm" disabled={busy || confirmClear || !inferenceKeyReady} title={inferenceKeyReady ? undefined : "Paste an inference key first"} onClick={() => void run(saved.id, index)}>
                          Retry interrupted request<span className="sr-only"> {row.customId}</span>
                        </Button>
                      )}
                    </div>
                  </article>
                ))}
                {!filtered.length && <p className="text-sm text-muted-foreground">No requests match this status.</p>}
              </div>
              <div data-batch-part="actions" className={batchActionsClass}>
                <Button variant="outline" disabled={!completed} onClick={() => downloadFile("sonnely-batch-results.jsonl", batchExport(saved, "results"))}>
                  <Download size={16} aria-hidden="true" /> Download results
                </Button>
                <Button variant="outline" disabled={completed === rows.length} onClick={() => downloadFile("sonnely-batch-checkpoints.jsonl", batchExport(saved, "needs-attention"))}>
                  <Download size={16} aria-hidden="true" /> Download errors and status
                </Button>
                {!confirmClear && <Button variant="outline" disabled={busy} onClick={() => setConfirmClear(true)}>Clear saved batch</Button>}
              </div>
              {confirmClear && (
                <Alert variant="warn" data-batch-part="notice" className="[overflow-wrap:anywhere]">
                  <p>Clearing removes this device’s results and checkpoints. Export any files you want to keep first.</p>
                  <div data-batch-part="actions" className={batchActionsClass + " mt-[9px]"}>
                    <Button variant="outline" disabled={busy} onClick={() => setConfirmClear(false)}>Keep batch</Button>
                    <Button disabled={busy} onClick={() => void clearBatch(saved.id)}>Clear this batch</Button>
                  </div>
                </Alert>
              )}
            </section>
          </Card>
        </>
      )}
    </div>
  );
}

function BatchWorkspaceLoaded({ boot, wallet, machine }: { boot: BatchBoot; wallet: string; machine: Remote<Batch> }) {
  const [saved, setSaved] = useState<BatchJob | undefined>(boot.job);
  const [ready, setReady] = useState(!boot.error);
  const [activity, setActivity] = useState<BatchActivity>("idle");
  const [pausing, setPausing] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(boot.error);
  const [issues, setIssues] = useState<BatchIssues>();
  const [scope, setScope] = useState<BatchScope>("all");
  const [inferenceKey, setInferenceKey] = useState("");
  const [keyDraft, setKeyDraft] = useState("");
  const [keyError, setKeyError] = useState("");
  const taskRef = useRef<AbortController | undefined>(undefined);
  const focusUploaderRef = useRef(false);
  const focusSummaryRef = useRef(false);
  const noteUploader = useCallback((node: HTMLInputElement | null) => {
    if (node && focusUploaderRef.current) {
      focusUploaderRef.current = false;
      node.focus();
    }
  }, []);
  const noteSummary = useCallback((node: HTMLHeadingElement | null) => {
    if (node && focusSummaryRef.current) {
      focusSummaryRef.current = false;
      node.focus();
    }
  }, []);

  async function reload() {
    if (taskRef.current) return;
    try {
      const job = await Effect.runPromise(readBatch(wallet));
      rememberBatch(wallet, job);
      setSaved(job ? resetInFlight(job) : undefined);
      setReady(true);
      setError("");
    } catch (failure) {
      setError(workMessage(failure));
    }
  }

  async function operate(kind: BatchOperation, perform: (signal: AbortSignal) => Promise<void>) {
    if (taskRef.current) return;
    const controller = new AbortController();
    taskRef.current = controller;
    setActivity(kind);
    setError("");
    setMessage("");
    try {
      await perform(controller.signal);
    } catch (failure) {
      setError(workMessage(failure));
    } finally {
      taskRef.current = undefined;
      setActivity("idle");
      setPausing(false);
    }
  }

  function handleUpdate(update: Update) {
    switch (update.kind) {
      case "checkpoint": rememberBatch(wallet, update.job); break;
      case "progress": setSaved(update.job); break;
      case "warning": setError(update.message); break;
      case "key-refused":
        setInferenceKey("");
        setKeyError("The inference key was refused (HTTP 401), so the batch stopped. Check that the key is active, unexpired and scoped for inference on this wallet, then paste it again.");
        break;
    }
  }

  const workflow = { wallet, send: (event: BatchEvent) => machine.send(event, wallet), update: handleUpdate };

  async function importBatch(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setIssues(undefined);
    await operate("importing", async (signal) => {
      const result = await Effect.runPromise(importSavedBatch(workflow, file, machine.state, signal));
      if (result?.kind === "issues") setIssues({ count: result.count, lines: result.lines });
      if (result?.kind === "imported") {
        focusSummaryRef.current = true;
        setSaved(result.job);
        setScope("all");
        const count = result.job.rows.length;
        setMessage(`${count} ${count === 1 ? "request" : "requests"} ready to run.`);
      }
    });
  }

  function submitKey(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const key = keyDraft.trim();
    if (!keyShape.test(key)) {
      setKeyError("Paste a workspace inference key beginning with sonnely_live_. Create one under API keys with the inference scope.");
      return;
    }
    setInferenceKey(key);
    setKeyDraft("");
    setKeyError("");
    setError("");
  }

  function forgetKey() {
    setInferenceKey("");
    setKeyDraft("");
    setKeyError("");
  }

  function pause() {
    taskRef.current?.abort();
    setPausing(true);
  }

  function run(jobId: string, retryIndex?: number) {
    return operate("running", async (signal) => {
      setMessage(await Effect.runPromise(runBatch({ ...workflow, jobId, key: inferenceKey, retryIndex, signal })));
    });
  }

  function clearBatch(jobId: string) {
    return operate("clearing", async (signal) => {
      if (!(await Effect.runPromise(clearSavedBatch(workflow, jobId, signal)))) return;
      focusUploaderRef.current = true;
      setSaved(undefined);
      setConfirmClear(false);
      setMessage("Batch files and checkpoints were cleared from this device.");
    });
  }

  const busy = activity !== "idle";
  const savedRows = saved?.rows ?? [];
  const mirrored = machine.state?.tag === "Working" && saved && machine.state.id === saved.id ? machine.state.rows : [];
  const rows = savedRows.map((row, index) => {
    const mirror = mirrored[index];
    return mirror?.customId === row.customId ? { ...row, status: machineRowStatus[mirror.status], detail: mirror.detail || row.detail } : row;
  });
  const completed = rows.filter((row) => row.status === "succeeded").length;
  const processed = rows.filter((row) => row.status === "succeeded" || row.status === "failed" || row.status === "review").length;
  const remaining = rows.filter((row) => row.status === "queued" || row.status === "blocked").length;
  const attention = rows.filter((row) => row.status !== "queued" && row.status !== "succeeded" && (row.status !== "sending" || activity !== "running")).length;
  const estimate = rows.reduce((sum, row) => sum + row.estimatedMaximum, 0);
  const filtered = rows.flatMap((row, index) => {
    if (scope === "remaining" && row.status !== "queued" && row.status !== "blocked") return [];
    if (scope === "attention" && (row.status === "queued" || row.status === "succeeded")) return [];
    if (scope === "completed" && row.status !== "succeeded") return [];
    return [{ row, index }];
  });

  return (
    <BatchWorkspaceView
      state={{
        saved,
        ready,
        activity,
        busy,
        pausing,
        confirmClear,
        message,
        error,
        machineError: machine.error,
        machineReady: machine.state !== undefined,
        issues,
        scope,
        inferenceKeyReady: inferenceKey !== "",
        keyDraft,
        keyError,
        rows,
        filtered,
        completed,
        processed,
        remaining,
        attention,
        estimate,
      }}
      actions={{
        importBatch,
        reload,
        submitKey,
        forgetKey,
        run,
        clearBatch,
        pause,
        setScope,
        setConfirmClear,
        setKeyDraft,
        noteUploader,
        noteSummary,
      }}
    />
  );
}
