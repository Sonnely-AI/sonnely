// spec/app/console/batch.md, "Story: Resume a batch on this device"
import { z } from "zod";
import { catalog } from "../../../../gen/app__console__catalog.ts";
import type { BatchRow as CanonicalBatchRow } from "../../../../gen/app__gateway__batch.ts";
import { providerIds, type ProviderId } from "./logs-shared.tsx";

export const batchLimits = { rows: 200, bytes: 4 * 1024 * 1024, delayMs: 5000 } as const;
export const batchEndpoint = "/v1/chat/completions";
export const batchMachine = "gateway-batch";
export const interruptedDetail = "The tab closed while this request was in flight.";
const utf8 = new TextEncoder();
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
const batchJobBase = z.object({
  id: z.uuid(),
  filename: z.string(),
  createdAt: z.int(),
  lastSentAt: z.int().optional(),
  rows: z.array(batchRowSchema).min(1).max(batchLimits.rows),
});
const batchJobSchema = z.discriminatedUnion("version", [
  batchJobBase.extend({ version: z.literal(1) }),
  batchJobBase.extend({ version: z.literal(2) }),
]);
export type BatchRow = z.infer<typeof batchRowSchema>;
export type BatchJob = z.infer<typeof batchJobSchema>;
export type BatchIssue = { line: number; detail: string };

const localRowStatus = {
  Queued: "queued",
  Sending: "sending",
  Succeeded: "succeeded",
  Failed: "failed",
  Blocked: "blocked",
  Interrupted: "interrupted",
  Review: "review",
} as const;

export function batchRowProgress(row: BatchRow, canonical: CanonicalBatchRow | undefined): BatchRow {
  if (canonical?.customId !== row.customId) return row;
  const status = localRowStatus[canonical.status];
  const reference = !hasBatchResult(row) && canonical.reference && (status === "succeeded" || status === "review")
    ? canonical.reference : row.reference;
  return status === row.status && reference === row.reference ? row : { ...row, status, reference };
}

export function hasBatchResult(row: BatchRow) {
  return record(row.output) && Array.isArray(row.output.choices);
}

const chatRoutes = catalog.flatMap((model) =>
  model.routes
    .filter((route) => route.endpoint === "chat/completions")
    .map((route) => ({ provider: model.provider as ProviderId, modelId: route.modelId, input: route.input, output: route.output })),
);

const liveCapabilitiesSchema = z.looseObject({
  data: z.array(z.looseObject({
    id: z.string(),
    sonnely: z.looseObject({
      routes: z.array(z.looseObject({
        provider: z.string(),
        capabilities: z.object({ tools: z.boolean(), structured_outputs: z.boolean() }).optional(),
      })),
    }),
  })),
});

export type BatchRouteCapabilities = ReadonlyMap<string, { tools: boolean; structuredOutputs: boolean }>;

export function batchRouteCapabilities(value: unknown): BatchRouteCapabilities | undefined {
  const parsed = liveCapabilitiesSchema.safeParse(value);
  if (!parsed.success) return undefined;
  return new Map(parsed.data.data.flatMap((model) =>
    model.sonnely.routes.flatMap((route) =>
      route.capabilities
        ? [[route.provider + "/" + model.id, { tools: route.capabilities.tools, structuredOutputs: route.capabilities.structured_outputs }] as const]
        : [],
    ),
  ));
}

export function savedBatchJob(value: unknown): BatchJob | undefined {
  const parsed = batchJobSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

export function replaceRow(job: BatchJob, index: number, row: BatchRow) {
  const rows = job.rows.slice();
  rows[index] = row;
  return { ...job, rows };
}

export function resetInFlight(job: BatchJob) {
  let changed = false;
  const rows = job.rows.map((row) => {
    if (job.version === 1 && (row.status === "sending" || row.status === "interrupted")) {
      changed = true;
      return { ...row, status: "review" as const, detail: "This row used the retired API-key batch flow. Check Request logs before importing a new batch." };
    }
    if (row.status !== "sending") return row;
    changed = true;
    return { ...row, status: "interrupted" as const, detail: interruptedDetail };
  });
  return changed ? { ...job, rows } : job;
}

export function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const knownModels = new Set(chatRoutes.map((route) => route.modelId));

function prepareLine(value: unknown, capabilities: BatchRouteCapabilities): { row: BatchRow } | { issue: string } {
  const parsed = inputLine.safeParse(value);
  if (!parsed.success) {
    const path = parsed.error.issues[0]?.path.join(".");
    return { issue: path ? "Check " + path + " for a nonstreaming chat request." : "Expected a JSONL chat request." };
  }
  const { custom_id: customId, body } = parsed.data;
  if (!knownModels.has(body.model)) return { issue: "The model is not in the Sonnely chat catalog." };
  const requested = body.provider?.only[0];
  const usesTools = body.tools || body.tool_choice !== undefined || body.messages.some((item) => item.role === "tool" || (item.role === "assistant" && item.tool_calls));
  const usesStructuredOutput = body.response_format !== undefined && body.response_format.type !== "text";
  const routeKey = (route: { provider: string }) => route.provider + "/" + body.model;
  const fits = (route: { provider: string }) => {
    const capability = capabilities.get(routeKey(route));
    return (!usesTools || capability?.tools === true) && (!usesStructuredOutput || capability?.structuredOutputs === true);
  };
  const staticRoutes = chatRoutes.filter((candidate) => candidate.modelId === body.model && (!requested || candidate.provider === requested));
  const liveRoutes = staticRoutes.filter((candidate) => capabilities.has(routeKey(candidate)));
  const route = requested
    ? staticRoutes[0]
    : staticRoutes.find((candidate) => capabilities.has(routeKey(candidate)) && fits(candidate))
      ?? liveRoutes.find((candidate) => candidate.provider === "near-ai")
      ?? liveRoutes[0]
      ?? staticRoutes.find((candidate) => candidate.provider === "near-ai")
      ?? staticRoutes[0];
  if (!route) return { issue: "No available route matches this model and provider." };
  const capability = capabilities.get(routeKey(route));
  if (usesTools && capability?.tools !== true) return { issue: "Tool calls are unavailable on this route." };
  if (usesStructuredOutput && capability?.structuredOutputs !== true) return { issue: "Structured output is unavailable on this route." };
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

export function preflightBatch(text: string, capabilities: BatchRouteCapabilities) {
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
    const result = prepareLine(data, capabilities);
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

export function batchExport(job: BatchJob, kind: "results" | "needs-attention") {
  const lines = job.rows.flatMap((row) => {
    const hasResult = hasBatchResult(row);
    if ((kind === "results") !== hasResult) return [];
    return [JSON.stringify({
      custom_id: row.customId,
      status: hasResult ? "succeeded" : row.status,
      request_id: row.reference ?? null,
      response: hasResult ? { status_code: 200, body: row.output } : null,
      error: hasResult || row.status === "succeeded" ? null : { status_code: row.httpStatus ?? null, message: row.detail ?? null },
    })];
  });
  return lines.length ? lines.join("\n") + "\n" : "";
}
