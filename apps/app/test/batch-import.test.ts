// spec/app/console/batch.md, "Story: Prepare and run a batch"
import { describe, expect, it } from "vitest";
import { batchRouteCapabilities, preflightBatch, resetInFlight, type BatchRow } from "../src/web/areas/console/batch-data.ts";

const model = "deepseek-ai/DeepSeek-V4.1-Flash-1017";

function jsonl(body: Record<string, unknown>) {
  return JSON.stringify({ custom_id: "row-1", method: "POST", url: "/v1/chat/completions", body }) + "\n";
}

function capabilities(tools: boolean, structuredOutputs: boolean) {
  const parsed = batchRouteCapabilities({
    data: [{ id: model, sonnely: { routes: [{ provider: "tinfoil", capabilities: { tools, structured_outputs: structuredOutputs } }] } }],
  });
  if (!parsed) throw new Error("capabilities payload did not parse");
  return parsed;
}

const agentBody = {
  model,
  provider: { only: ["tinfoil"] },
  messages: [{ role: "user", content: "hello" }],
  tools: [{ type: "function", function: { name: "lookup", parameters: { type: "object", properties: {} } } }],
  response_format: { type: "json_object" },
  max_tokens: 32,
};

describe("Prepare and run a batch (spec/app/console/batch.md, \"Story: Prepare and run a batch\")", () => {
  it("accepts tool and structured-output rows when the live route advertises them", () => {
    const result = preflightBatch(jsonl(agentBody), capabilities(true, true));
    expect({ issues: result.issueCount, rows: result.rows.length, provider: result.rows[0]?.body.provider.only[0] }).toEqual({ issues: 0, rows: 1, provider: "tinfoil" });
  });

  it("rejects tool and structured-output rows when the live route does not advertise them", () => {
    const result = preflightBatch(jsonl(agentBody), capabilities(false, false));
    expect(result.issueCount).toBe(1);
    expect(result.issues[0]?.detail).toBe("Tool calls are unavailable on this route.");
  });

  it("moves retired version-one in-flight rows to review even without a key fingerprint", () => {
    const row: BatchRow = {
      customId: "row-1",
      body: { model, provider: { only: ["tinfoil"] }, messages: [{ role: "user", content: "hello" }], max_cost_microusd: 1 },
      estimatedMaximum: 1,
      status: "interrupted" as const,
    };
    const migrated = resetInFlight({ version: 1, id: "123e4567-e89b-42d3-a456-426614174000", filename: "batch.jsonl", createdAt: 1, rows: [row] });
    expect({ status: migrated.rows[0]?.status, detail: migrated.rows[0]?.detail }).toEqual({ status: "review", detail: "This row used the retired API-key batch flow. Check Request logs before importing a new batch." });
  });

  it("keeps version-two in-flight rows retryable as interrupted", () => {
    const row: BatchRow = {
      customId: "row-1",
      body: { model, provider: { only: ["tinfoil"] }, messages: [{ role: "user", content: "hello" }], max_cost_microusd: 1 },
      estimatedMaximum: 1,
      status: "sending" as const,
    };
    const migrated = resetInFlight({ version: 2, id: "123e4567-e89b-42d3-a456-426614174000", filename: "batch.jsonl", createdAt: 1, rows: [row] });
    expect({ status: migrated.rows[0]?.status, detail: migrated.rows[0]?.detail }).toEqual({ status: "interrupted", detail: "The tab closed while this request was in flight." });
  });
});
