// spec/app/console/batch.md, "Story: Prepare and run a batch"
import { browserRequest } from "../../browser-transport.vibe";
import { ArrowUpRight, Download, Files, KeyRound, Pause, Play, RefreshCw, Upload } from "lucide-react";
import { Suspense, use, useCallback, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Select, Alert, Button, Card, Input, Label, Progress } from "@repo/ui";
import { z } from "zod";
import type { Batch } from "../../../../gen/app__console__batch.ts";
import { catalog } from "../../../../gen/app__console__catalog.ts";
import { readRemoteState, useRemote, type Remote } from "../../remote.ts";
import { useWorkspaceSession } from "./frame.tsx";
import { WorkspaceHeading, creditBalance } from "./bits.tsx";
import { providerIds, providerNames } from "./logs-shared.tsx";
import "./batch.css";

const batchLimits = { rows: 200, bytes: 4 * 1024 * 1024, delayMs: 5000 } as const;
const batchEndpoint = "/v1/chat/completions";
const batchMachine = "console__batch";
const interruptedDetail = "The tab closed while this request was in flight.";
const utf8 = new TextEncoder();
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

const requestLimits = { bodyBytes: 36_000, messages: 32, charactersPerMessage: 12_000, defaultOutputTokens: 512, maxOutputTokens: 2_048 } as const;
const toolName = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const callId = z.string().min(1).max(200);
const jsonSchema = z.record(z.string(), z.json());
const functionTool = z.strictObject({
  type: z.literal("function"),
  function: z.strictObject({
    name: toolName,
    description: z.string().max(2048).optional(),
    parameters: jsonSchema.optional(),
    strict: z.boolean().nullable().optional(),
  }),
});
const toolChoice = z.union([
  z.enum(["auto", "none", "required"]),
  z.strictObject({ type: z.literal("function"), function: z.strictObject({ name: toolName }) }),
]);
const toolCall = z.object({
  id: callId,
  type: z.literal("function"),
  function: z.object({ name: toolName, arguments: z.string() }),
});
const responseFormat = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("text") }),
  z.strictObject({ type: z.literal("json_object") }),
  z.strictObject({
    type: z.literal("json_schema"),
    json_schema: z.strictObject({
      name: toolName,
      description: z.string().max(2048).optional(),
      schema: jsonSchema,
      strict: z.boolean().nullable().optional(),
    }),
  }),
]);
const messageText = z.string().min(1).max(requestLimits.charactersPerMessage);
const completionMessage = z.discriminatedUnion("role", [
  z.strictObject({ role: z.literal("system"), content: messageText }),
  z.strictObject({ role: z.literal("user"), content: messageText }),
  z.strictObject({
    role: z.literal("assistant"),
    content: messageText.nullable().optional(),
    tool_calls: z.array(toolCall).min(1).max(16).optional(),
  }),
  z.strictObject({ role: z.literal("tool"), content: messageText, tool_call_id: z.string().min(1).max(200) }),
]);
const providerPin = z.strictObject({ only: z.tuple([z.enum(providerIds)]) });
const batchBody = z.strictObject({
  model: z.string().min(1).max(100),
  messages: z.array(completionMessage).min(1).max(requestLimits.messages),
  max_tokens: z.int().min(1).max(requestLimits.maxOutputTokens).optional(),
  max_cost_microusd: z.int().positive().optional(),
  provider: providerPin.optional(),
  stream: z.literal(false).optional(),
  tools: z.array(functionTool).min(1).max(16).optional(),
  tool_choice: toolChoice.optional(),
  response_format: responseFormat.optional(),
});
const batchRequestBody = batchBody.extend({ provider: providerPin, max_cost_microusd: z.int().positive() });
const inputLine = z.strictObject({
  custom_id: z.string().trim().min(1).max(120).regex(/^[^\p{Cc}]+$/u),
  method: z.literal("POST"),
  url: z.enum([batchEndpoint, "/api/sonnely/v1/chat/completions", "/chat/completions"]),
  body: batchBody,
});
const batchStatuses = ["queued", "sending", "succeeded", "failed", "blocked", "interrupted", "review"] as const;
const batchRowSchema = z.object({
  customId: z.string(),
  body: batchRequestBody,
  estimatedMaximum: z.int().nonnegative(),
  status: z.enum(batchStatuses),
  detail: z.string().optional(),
  reference: z.string().optional(),
  keyFingerprint: z.string().regex(/^[a-f0-9]{64}$/).optional(),
  httpStatus: z.int().optional(),
  output: z.unknown().optional(),
});
const batchJobSchema = z.object({
  version: z.literal(1),
  id: z.uuid(),
  filename: z.string(),
  createdAt: z.int(),
  lastSentAt: z.int().optional(),
  rows: z.array(batchRowSchema).min(1).max(batchLimits.rows),
});
type BatchRow = z.infer<typeof batchRowSchema>;
type BatchJob = z.infer<typeof batchJobSchema>;
type BatchIssue = { line: number; detail: string };

type ProviderId = (typeof providerIds)[number];

const chatRoutes = catalog.flatMap((model) =>
  model.routes
    .filter((route) => route.endpoint === "chat/completions")
    .map((route) => ({ provider: model.provider as ProviderId, modelId: route.modelId, input: route.input, output: route.output })),
);

function downloadFile(filename: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/x-ndjson" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

type BatchBoot = { job: BatchJob | undefined; error: string };

const storeName = "wallets";

function openBatchDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const opening = indexedDB.open("sonnely-batch-inference", 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore(storeName);
    opening.onerror = () => reject(new Error("Batch storage is unavailable on this device."));
    opening.onsuccess = () => resolve(opening.result);
  });
}

function savedBatchJob(value: unknown): BatchJob | undefined {
  const parsed = batchJobSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

async function readBatch(wallet: string) {
  const database = await openBatchDatabase();
  try {
    return await new Promise<BatchJob | undefined>((resolve, reject) => {
      const reading = database.transaction(storeName).objectStore(storeName).get(wallet);
      reading.onsuccess = () => {
        if (reading.result === undefined) {
          resolve(undefined);
          return;
        }
        const job = savedBatchJob(reading.result);
        if (!job) reject(new Error("This device’s saved batch cannot be opened."));
        else resolve(job);
      };
      reading.onerror = () => reject(new Error("Could not read this device’s saved batch."));
    });
  } finally {
    database.close();
  }
}

function rememberBatch(wallet: string, job: BatchJob | undefined, error = "") {
  const reading = batchReads.get(wallet);
  if (reading) {
    reading.boot.job = job ? resetInFlight(job) : undefined;
    reading.boot.error = error;
  }
}

async function writeBatch(wallet: string, job?: BatchJob) {
  const database = await openBatchDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const writing = database.transaction(storeName, "readwrite");
      if (job) writing.objectStore(storeName).put(job, wallet);
      else writing.objectStore(storeName).delete(wallet);
      writing.oncomplete = () => {
        rememberBatch(wallet, job);
        resolve();
      };
      writing.onerror = () => reject(new Error("Could not save this device’s batch checkpoint."));
    });
  } finally {
    database.close();
  }
}

function replaceRow(job: BatchJob, index: number, row: BatchRow) {
  const rows = job.rows.slice();
  rows[index] = row;
  return { ...job, rows };
}

function resetInFlight(job: BatchJob) {
  let changed = false;
  const rows = job.rows.map((row) => {
    if (row.status !== "sending") return row;
    changed = true;
    return { ...row, status: "interrupted" as const, detail: interruptedDetail };
  });
  return changed ? { ...job, rows } : job;
}

async function withBatchWallet<T>(wallet: string, work: () => Promise<T>) {
  if (!navigator.locks) throw new Error("Open Batch in a browser that supports local workspace locking.");
  return navigator.locks.request("sonnely-batch:" + wallet, { ifAvailable: true }, async (lock) => {
    if (!lock) throw new Error("This wallet’s batch is open in another tab. Pause it there before continuing.");
    return work();
  });
}

function waitForBatchSlot(lastSentAt: number | undefined, signal: AbortSignal) {
  const delay = Math.max(0, (lastSentAt ?? 0) + batchLimits.delayMs - Date.now());
  if (!delay || signal.aborted) return;
  return new Promise<void>((resolve) => {
    const slot = AbortSignal.timeout(delay);
    const done = () => {
      slot.removeEventListener("abort", done);
      signal.removeEventListener("abort", done);
      resolve();
    };
    slot.addEventListener("abort", done, { once: true });
    signal.addEventListener("abort", done, { once: true });
  });
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function routeCapabilities(modelId: string, provider: string) {
  const deepseek = modelId === "deepseek-ai/DeepSeek-V4.1-Flash-1017";
  return {
    tools: deepseek && (provider === "phala" || provider === "tinfoil") && agentFeatures,
    structured_outputs: deepseek && provider === "tinfoil" && agentFeatures,
  };
}

const agentFeatures = false;
const knownModels = new Set(chatRoutes.map((route) => route.modelId));

function prepareLine(value: unknown): { row: BatchRow } | { issue: string } {
  const parsed = inputLine.safeParse(value);
  if (!parsed.success) {
    const path = parsed.error.issues[0]?.path.join(".");
    return { issue: path ? "Check " + path + " for a nonstreaming chat request." : "Expected a JSONL chat request." };
  }
  const { custom_id: customId, body } = parsed.data;
  if (!knownModels.has(body.model)) return { issue: "The model is not in the Sonnely chat catalog." };
  const requested = body.provider?.only[0];
  const route = chatRoutes.find((candidate) => candidate.modelId === body.model && (requested ? candidate.provider === requested : candidate.provider === "near-ai"))
    ?? chatRoutes.find((candidate) => candidate.modelId === body.model && (!requested || candidate.provider === requested));
  if (!route) return { issue: "No available route matches this model and provider." };
  const capabilities = routeCapabilities(body.model, route.provider);
  const usesTools = body.tools || body.tool_choice !== undefined || body.messages.some((item) => item.role === "tool" || (item.role === "assistant" && item.tool_calls));
  if (usesTools && !capabilities.tools) return { issue: "Tool calls are unavailable on this route." };
  if (body.response_format && body.response_format.type !== "text" && !capabilities.structured_outputs) return { issue: "Structured output is unavailable on this route." };
  if (body.tool_choice && !body.tools) return { issue: "tool_choice requires tools." };
  if (body.messages.some((item) => item.role === "assistant" && !item.content && !item.tool_calls)) return { issue: "Assistant messages require content or tool calls." };
  const shape = { tools: body.tools, tool_choice: body.tool_choice, response_format: body.response_format };
  const bytes = utf8.encode(JSON.stringify(body.messages)).length + (body.tools || body.tool_choice || body.response_format ? utf8.encode(JSON.stringify(shape)).length : 0);
  const estimatedMaximum = Math.max(1, Math.ceil((route.input * (bytes + 256)) / 1_000_000 + (route.output * (body.max_tokens ?? requestLimits.defaultOutputTokens)) / 1_000_000));
  if (body.max_cost_microusd !== undefined && estimatedMaximum > body.max_cost_microusd) return { issue: "The reservation estimate exceeds max_cost_microusd." };
  const request: BatchRow["body"] = { ...body, provider: { only: [route.provider] }, max_cost_microusd: body.max_cost_microusd ?? estimatedMaximum };
  if (utf8.encode(JSON.stringify(request)).length > requestLimits.bodyBytes) return { issue: "The request exceeds Sonnely’s per-request body limit." };
  return { row: { customId, body: request, estimatedMaximum, status: "queued" } };
}

function preflightBatch(text: string) {
  const rows: BatchRow[] = [];
  const issues: BatchIssue[] = [];
  const ids = new Set<string>();
  let issueCount = 0;
  const reject = (line: number, detail: string) => {
    issueCount++;
    if (issues.length < 12) issues.push({ line, detail });
  };
  if (utf8.encode(text).length > batchLimits.bytes) {
    reject(0, "Choose a file up to 4 MiB.");
    return { rows, issues, issueCount };
  }
  let inputCount = 0;
  for (const [index, raw] of text.replace(/^\uFEFF/, "").split(/\r?\n/).entries()) {
    if (!raw.trim()) continue;
    const line = index + 1;
    if (++inputCount > batchLimits.rows) {
      reject(line, "Split this file into batches of at most 200 requests.");
      break;
    }
    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      reject(line, "Expected one complete JSON object on this line.");
      continue;
    }
    const result = prepareLine(data);
    if ("issue" in result) reject(line, result.issue);
    else if (ids.has(result.row.customId)) reject(line, "Each custom_id must be unique.");
    else {
      ids.add(result.row.customId);
      rows.push(result.row);
    }
  }
  if (!inputCount) reject(0, "The file contains no requests.");
  return { rows, issues, issueCount };
}

function batchExport(job: BatchJob, kind: "results" | "needs-attention") {
  const lines = job.rows.flatMap((row) => {
    const succeeded = row.status === "succeeded";
    if ((kind === "results") !== succeeded) return [];
    return [JSON.stringify({
      custom_id: row.customId,
      status: row.status === "sending" ? "interrupted" : row.status,
      request_id: row.reference ?? null,
      response: succeeded ? { status_code: row.httpStatus, body: row.output } : null,
      error: succeeded ? null : { status_code: row.httpStatus ?? null, message: row.detail ?? null },
    })];
  });
  return lines.length ? lines.join("\n") + "\n" : "";
}

const keyShape = /^sonnely_live_[A-Za-z0-9_-]{20,80}$/;

function batchKeyError(httpStatus: number | undefined) {
  return httpStatus === 401;
}

async function sendBatchRow(wallet: string, key: string, jobId: string, index: number, row: BatchRow): Promise<BatchRow> {
  try {
    const response = await browserRequest("/api/sonnely/batch/chat", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${key}`,
        "idempotency-key": `batch:${jobId}:${index}`,
        "x-sonnely-batch-wallet": wallet,
      },
      body: JSON.stringify(row.body),
    });
    const reference = response.headers.get("x-sonnely-request-id") ?? undefined;
    const validReference = reference && /^[a-z0-9]{20,80}$/.test(reference) ? reference : undefined;
    let output: unknown;
    let detail = "";
    try {
      output = await response.json();
      if (record(output) && typeof output.error === "string") detail = output.error.slice(0, 240);
      else if (record(output) && record(output.error) && typeof output.error.message === "string") detail = output.error.message.slice(0, 240);
    } catch {
      output = undefined;
    }
    if (response.ok && validReference && record(output) && Array.isArray(output.choices)) return { ...row, status: "succeeded", reference: validReference, httpStatus: response.status, output, detail: undefined };
    if (response.status === 409 && validReference) return { ...row, status: "review", reference: validReference, httpStatus: response.status, detail: detail || "This request may already have been accepted. Check settlement in Request logs." };
    if (response.status === 401 && !validReference) return { ...row, status: "blocked", httpStatus: response.status, detail: detail || "The inference key was refused. Paste a valid key and run the batch again." };
    if ([402, 403, 429].includes(response.status) && !validReference) return { ...row, status: "blocked", httpStatus: response.status, detail: detail || "The workspace cannot send more batch requests right now." };
    if ([400, 404, 413, 415, 422].includes(response.status) && !validReference) return { ...row, status: "failed", httpStatus: response.status, detail: detail || "The batch request was rejected before inference." };
    return validReference
      ? { ...row, status: "review", reference: validReference, httpStatus: response.status, detail: detail || "Check settlement in Request logs." }
      : { ...row, status: "interrupted", httpStatus: response.status, detail: detail || "The request outcome is unknown." };
  } catch (failure) {
    return { ...row, status: "interrupted", detail: failure instanceof Error ? failure.message.slice(0, 240) : "The request outcome is unknown." };
  }
}

function workMessage(error: unknown) {
  return error instanceof Error ? error.message : "Batch could not continue.";
}

export function BatchSection() {
  const session = useWorkspaceSession();
  const machine = useRemote(batchMachine);
  const wallet = session.state?.tag === "SignedIn" ? session.state.wallet : undefined;
  if (!wallet) {
    return (
      <div data-batch-part="root" className="grid gap-4.5 min-w-0">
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
    const promise = readBatch(wallet)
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

async function sendMachine(machine: Remote<Batch>, wallet: string, index: number, row: BatchRow) {
  if (row.status === "succeeded") return machine.send({ type: "succeed", index }, wallet);
  if (row.status === "failed") return machine.send({ type: "failed", index, detail: row.detail ?? "" }, wallet);
  if (row.status === "blocked") return machine.send({ type: "block", index, detail: row.detail ?? "" }, wallet);
  if (row.status === "interrupted") return machine.send({ type: "interrupt", index, detail: row.detail ?? "" }, wallet);
  if (row.status === "review") return machine.send({ type: "review", index, detail: row.detail ?? "" }, wallet);
  return true;
}

async function recoverBatchCheckpoint(wallet: string, machine: Remote<Batch>, loaded: BatchJob) {
  const checkpoint = await readRemoteState(batchMachine, wallet);
  if (checkpoint?.tag !== "Working" || checkpoint.id !== loaded.id || checkpoint.rows.length !== loaded.rows.length ||
      checkpoint.rows.some((row, index) => {
        const local = loaded.rows[index];
        return row.customId !== local?.customId || row.model !== local.body.model;
      })) {
    throw new Error("The workspace batch no longer matches this device’s checkpoint. Refresh before running again.");
  }
  const pending = checkpoint.rows.findIndex((row) => row.status === "Sending");
  let job = resetInFlight(loaded);
  const prior = job.rows[pending];
  if (prior?.status === "queued") job = replaceRow(job, pending, { ...prior, status: "interrupted", detail: interruptedDetail });
  if (job !== loaded) await writeBatch(wallet, job);
  if (prior && !(await sendMachine(machine, wallet, pending, job.rows[pending]))) {
    throw new Error("The workspace could not recover this device’s checkpoint. Refresh before running again.");
  }
  return { job, checkpoint, recovered: pending };
}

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
    <div data-batch-part="root" className="grid gap-4.5 min-w-0">
      <WorkspaceHeading icon={Files} title="Batch" description="Run a JSONL file through private inference and save the results on this device.">
        <Button asChild variant="outline">
          <a href="/docs/batch">Batch guide <ArrowUpRight size={15} aria-hidden="true" /></a>
        </Button>
      </WorkspaceHeading>
      <p aria-live="polite" data-batch-part="message" className="m-0">{message}</p>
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
            <Label data-batch-part="upload" className="relative flex items-center gap-3 min-h-19 p-3">
              <Upload size={18} aria-hidden="true" />
              <span data-batch-part="upload-copy" className="grid gap-0.5">
                <strong>Choose JSONL file</strong>
                <span className="text-sm text-muted-foreground">Each line needs a custom ID, endpoint, and request body.</span>
              </span>
              <Input ref={noteUploader} type="file" accept=".jsonl,.ndjson,application/x-ndjson" aria-label="Choose JSONL file" disabled={busy || !ready || !machineReady} onChange={(event) => void importBatch(event)} />
            </Label>
            {issues && (
              <Alert variant="destructive" data-batch-part="issues" className="[overflow-wrap:anywhere] grid gap-1.5">
                <strong>Found {issues.count} {issues.count === 1 ? "issue" : "issues"} in this file.</strong>
                <ul>{issues.lines.map((issue) => <li key={issue.line}>{issue.line ? "Line " + issue.line + " · " : ""}{issue.detail}</li>)}</ul>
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
                  <p role="status"><KeyRound size={15} aria-hidden="true" /> Key ready for this tab.</p>
                  <Button variant="outline" size="sm" disabled={busy} onClick={forgetKey}>Use a different key</Button>
                </div>
              ) : (
                <form data-batch-part="key-form" className="grid gap-2.5 max-w-140" onSubmit={submitKey}>
                  <Label htmlFor="batch-inference-key" className="grid gap-1 text-sm font-medium text-muted-foreground">
                    Workspace inference key
                  </Label>
                  <Input
                    id="batch-inference-key"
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
                  <div data-batch-part="actions" className="flex flex-wrap items-center gap-2">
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
                <div data-batch-part="actions" className="flex flex-wrap items-center gap-2">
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
              <dl data-batch-part="stats" className="grid grid-cols-[repeat(auto-fit,_minmax(min(100%,_140px),_1fr))] gap-2 m-0">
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
                <label data-batch-part="filter" className="grid gap-1">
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
                  <article data-batch-part="row" className="grid grid-cols-[minmax(0,_1.2fr)_minmax(0,_1fr)_minmax(0,_auto)] items-start [gap:8px_16px] [padding:8px_0]" key={row.customId}>
                    <div data-batch-part="request-name" className="grid gap-[3px] [overflow-wrap:anywhere]">
                      <strong>{row.customId}</strong>
                      <span className="text-sm text-muted-foreground">{row.body.model} · {providerNames[row.body.provider.only[0]] ?? row.body.provider.only[0]}</span>
                    </div>
                    <div>
                      <span data-batch-part="badge" className="inline-block mb-1 [padding:3px_8px]" data-status={row.status}>{row.status === "sending" && activity === "running" ? "In progress" : statusLabels[row.status]}</span>
                      {row.detail && <p className="mt-1 text-sm text-muted-foreground">{row.detail}</p>}
                    </div>
                    <div data-batch-part="actions" className="flex flex-wrap items-center gap-2">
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
              <div data-batch-part="actions" className="flex flex-wrap items-center gap-2">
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
                  <div data-batch-part="actions" className="mt-[9px] flex flex-wrap items-center gap-2">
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
      const job = await readBatch(wallet);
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
      await withBatchWallet(wallet, () => perform(controller.signal));
    } catch (failure) {
      setError(workMessage(failure));
    } finally {
      taskRef.current = undefined;
      setActivity("idle");
      setPausing(false);
    }
  }

  async function importBatch(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !wallet) return;
    setIssues(undefined);
    await operate("importing", async (signal) => {
      if (file.size > batchLimits.bytes) throw new Error("Choose a JSONL file up to 4 MiB.");
      if (await readBatch(wallet)) throw new Error("Clear the saved batch before importing a new file.");
      const result = preflightBatch(await file.text());
      if (signal.aborted) return;
      if (result.issueCount) {
        setIssues({ count: result.issueCount, lines: result.issues });
        return;
      }
      const next: BatchJob = { version: 1, id: crypto.randomUUID(), filename: file.name, createdAt: Date.now(), rows: result.rows };
      await writeBatch(wallet, next);
      if (machine.state?.tag !== "Idle") await machine.send({ type: "clear" }, wallet);
      if (!(await machine.send({ type: "submit", id: next.id, filename: next.filename, requests: next.rows.map((row) => ({ customId: row.customId, model: row.body.model })) }, wallet))) {
        setError("The batch machine refused this batch, so the progress display may be out of sync. Refresh the saved batch.");
      }
      focusSummaryRef.current = true;
      setSaved(next);
      setScope("all");
      setMessage(`${next.rows.length} ${next.rows.length === 1 ? "request" : "requests"} ready to run.`);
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

  async function run(jobId: string, retryIndex?: number) {
    if (!wallet) return;
    const key = inferenceKey;
    if (!keyShape.test(key)) {
      setError("Batch requests authenticate with a workspace inference key. Paste one below before running.");
      return;
    }
    await operate("running", async (signal) => {
      const loaded = await readBatch(wallet);
      if (!loaded || loaded.id !== jobId) throw new Error("This batch changed in another tab. Refresh the saved batch.");
      const { job: resumed, checkpoint, recovered } = await recoverBatchCheckpoint(wallet, machine, loaded);
      const digest = await crypto.subtle.digest("SHA-256", utf8.encode(key));
      const keyFingerprint = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
      let job = resumed;
      setSaved(job);
      const selected = job.rows.flatMap((row, index) => (retryIndex === undefined ? row.status === "queued" || row.status === "blocked" : index === retryIndex && row.status === "interrupted") ? [index] : []);
      for (const index of selected) {
        if (signal.aborted) break;
        const previous = job.rows[index];
        const retrying = retryIndex === index && (recovered === index || checkpoint.rows[index]?.status === "Interrupted");
        if (retryIndex === index && previous.keyFingerprint !== keyFingerprint) {
          throw new Error(previous.keyFingerprint ? "Use the same inference key to retry this interrupted request." : "The inference key used for this older checkpoint is unknown. Check Request logs before starting a new batch.");
        }
        await waitForBatchSlot(job.lastSentAt, signal);
        if (signal.aborted) break;
        const row: BatchRow = { customId: previous.customId, body: previous.body, estimatedMaximum: previous.estimatedMaximum, status: "sending", keyFingerprint };
        const started = { ...replaceRow(job, index, row), lastSentAt: Date.now() };
        await writeBatch(wallet, started);
        if (signal.aborted) {
          await writeBatch(wallet, job);
          break;
        }
        if (retrying && !(await machine.send({ type: "retry", index }, wallet))) {
          await writeBatch(wallet, job);
          throw new Error("The batch machine refused to retry this row. Refresh the saved batch before running again.");
        }
        if (!(await machine.send({ type: "start", index }, wallet))) {
          await writeBatch(wallet, job);
          throw new Error("The batch machine refused to start this row, so the request was not sent. Refresh the saved batch before running again.");
        }
        setSaved(started);
        const result = await sendBatchRow(wallet, key, job.id, index, row);
        job = replaceRow(started, index, result);
        await writeBatch(wallet, job);
        if (!(await sendMachine(machine, wallet, index, result))) {
          setError("The batch machine rejected a row update, so the progress display may be out of sync. Refresh the saved batch.");
        }
        setSaved(job);
        if (batchKeyError(result.httpStatus)) {
          setInferenceKey("");
          setKeyError("The inference key was refused (HTTP 401), so the batch stopped. Check that the key is active, unexpired and scoped for inference on this wallet, then paste it again.");
          break;
        }
        if (result.status === "blocked" || result.status === "interrupted") break;
      }
      if (signal.aborted) setMessage("Batch paused. Your progress is saved on this device.");
      else if (job.rows.some((row) => row.status === "blocked")) setMessage("Batch paused on a blocked request.");
      else if (job.rows.some((row) => row.status === "interrupted")) setMessage("Batch needs attention. Review interrupted rows.");
      else if (job.rows.some((row) => row.status === "queued")) setMessage("Checkpoint saved. You can resume remaining requests.");
      else setMessage("Batch finished. Review the results and any requests that need attention.");
    });
  }

  async function clearBatch(jobId: string) {
    if (!wallet) return;
    await operate("clearing", async (signal) => {
      const job = await readBatch(wallet);
      if (!job || job.id !== jobId) throw new Error("This batch changed in another tab. Refresh the saved batch.");
      if (signal.aborted) return;
      await writeBatch(wallet);
      if (!(await machine.send({ type: "clear" }, wallet))) {
        setError("The batch machine refused to clear, so the progress display may be out of sync.");
      }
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
