// spec/app/console/batch.md, "Story: Resume a batch on this device"
import { describe, expect, it } from "vitest";
import { batchRouteCapabilities, preflightBatch, resetInFlight, type BatchRow } from "../src/web/areas/console/batch-data.ts";

const model = "deepseek-ai/DeepSeek-V4.1-Flash-1017";

function jsonl(body: Record<string, unknown>) {
  return JSON.stringify({ custom_id: "row-1", method: "POST", url: "/v1/chat/completions", body }) + "\n";
}

function capabilitiesFor(routes: ReadonlyArray<readonly [string, boolean, boolean]>) {
  const parsed = batchRouteCapabilities({
    data: [{ id: model, sonnely: { routes: routes.map(([provider, tools, structured_outputs]) => ({ provider, capabilities: { tools, structured_outputs } })) } }],
  });
  if (!parsed) throw new Error("capabilities payload did not parse");
  return parsed;
}

function capabilities(tools: boolean, structuredOutputs: boolean) {
  return capabilitiesFor([["tinfoil", tools, structuredOutputs]]);
}

function withoutProvider(body: Record<string, unknown>) {
  const copy = { ...body };
  delete copy.provider;
  return copy;
}

const agentBody = {
  model,
  provider: { only: ["tinfoil"] },
  messages: [{ role: "user", content: "hello" }],
  tools: [{ type: "function", function: { name: "lookup", parameters: { type: "object", properties: {} } } }],
  response_format: { type: "json_object" },
  max_tokens: 32,
};

describe("Prepare and resume a batch (spec/app/console/batch.md, \"Story: Resume a batch on this device\")", () => {
  it("accepts tool and structured-output rows when the live route advertises them", () => {
    const result = preflightBatch(jsonl(agentBody), capabilities(true, true));
    expect({ issues: result.issueCount, rows: result.rows.length, provider: result.rows[0]?.body.provider.only[0] }).toEqual({ issues: 0, rows: 1, provider: "tinfoil" });
  });

  it("rejects tool and structured-output rows when the live route does not advertise them", () => {
    const result = preflightBatch(jsonl(agentBody), capabilities(false, false));
    expect(result.issueCount).toBe(1);
    expect(result.issues[0]?.detail).toBe("Tool calls are unavailable on this route.");
  });

  it("chooses a compatible live route for an unpinned tool and structured-output row", () => {
    const live = capabilitiesFor([["phala", true, false], ["tinfoil", true, true]]);
    const result = preflightBatch(jsonl(withoutProvider(agentBody)), live);
    expect({ issues: result.issueCount, provider: result.rows[0]?.body.provider.only[0] }).toEqual({ issues: 0, provider: "tinfoil" });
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
