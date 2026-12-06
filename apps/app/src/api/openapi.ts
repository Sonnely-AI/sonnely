// spec/app/docs/index.md, "Every endpoint the reference lists is documented"
import { realtimeModelId } from "../../gen/app__gateway.ts";
import { audioTranslationUploadDescription, imageSizeDescription, imageSizePatternSource, multipartFileLimitLabel, redactTextCharacters } from "./gateway/specialized-contract.ts";

const provider = { type: "string", enum: ["near-ai", "phala", "tinfoil"] };

const microUsd = { type: "integer", description: "Integer micro-USD (1/1,000,000 USD)." };

const errorShape = {
  type: "object",
  properties: {
    error: {
      type: "object",
      properties: {
        message: { type: "string" },
        type: { type: "string", enum: ["invalid_request_error", "insufficient_quota", "server_error", "sonnely_error", "gone"] },
      },
      required: ["message", "type"],
    },
  },
  required: ["error"],
};

const errorResponse = (description: string) => ({
  description,
  content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
});

const requestIdHeaders = {
  "X-Sonnely-Request-Id": { description: "The request reference for Usage and Request logs.", schema: { type: "string" } },
  "X-Sonnely-Provider": { description: "The provider that served the request.", schema: provider },
};

const usage = {
  type: "object",
  properties: {
    prompt_tokens: { type: "integer" },
    completion_tokens: { type: "integer" },
    total_tokens: { type: "integer" },
  },
  required: ["prompt_tokens", "completion_tokens", "total_tokens"],
};

const toolCall = {
  type: "object",
  properties: {
    id: { type: "string", minLength: 1, maxLength: 200 },
    type: { type: "string", const: "function" },
    function: {
      type: "object",
      properties: {
        name: { type: "string", pattern: "^[A-Za-z0-9_-]{1,64}$" },
        arguments: { type: "string" },
      },
      required: ["name", "arguments"],
    },
  },
  required: ["id", "type", "function"],
};

const messageText = { type: "string", minLength: 1, maxLength: 12_000 };

const chatMessage = {
  oneOf: [
    {
      type: "object",
      properties: { role: { type: "string", const: "system" }, content: messageText },
      required: ["role", "content"],
      additionalProperties: false,
    },
    {
      type: "object",
      properties: { role: { type: "string", const: "user" }, content: messageText },
      required: ["role", "content"],
      additionalProperties: false,
    },
    {
      type: "object",
      properties: {
        role: { type: "string", const: "assistant" },
        content: { ...messageText, type: ["string", "null"] },
        tool_calls: { type: "array", items: toolCall, minItems: 1, maxItems: 16 },
      },
      required: ["role"],
      additionalProperties: false,
    },
    {
      type: "object",
      properties: { role: { type: "string", const: "tool" }, content: messageText, tool_call_id: { type: "string", minLength: 1, maxLength: 200 } },
      required: ["role", "content", "tool_call_id"],
      additionalProperties: false,
    },
  ],
};

const providerPolicy = {
  type: "object",
  description: "Pin one route, or list two or three distinct providers in order with allow_fallbacks: true.",
  properties: {
    only: { type: "array", items: provider, minItems: 1, maxItems: 3, uniqueItems: true },
    allow_fallbacks: { type: "boolean" },
  },
  required: ["only"],
  additionalProperties: false,
};

const functionTool = {
  type: "object",
  properties: {
    type: { type: "string", const: "function" },
    function: {
      type: "object",
      properties: {
        name: { type: "string", pattern: "^[A-Za-z0-9_-]{1,64}$" },
        description: { type: "string", maxLength: 2048 },
        parameters: { type: "object" },
        strict: { type: ["boolean", "null"] },
      },
      required: ["name"],
      additionalProperties: false,
    },
  },
  required: ["type", "function"],
  additionalProperties: false,
};

const responseFormat = {
  oneOf: [
    { type: "object", properties: { type: { type: "string", const: "text" } }, required: ["type"], additionalProperties: false },
    { type: "object", properties: { type: { type: "string", const: "json_object" } }, required: ["type"], additionalProperties: false },
    {
      type: "object",
      properties: {
        type: { type: "string", const: "json_schema" },
        json_schema: {
          type: "object",
          properties: {
            name: { type: "string", pattern: "^[A-Za-z0-9_-]{1,64}$" },
            description: { type: "string", maxLength: 2048 },
            schema: { type: "object" },
            strict: { type: ["boolean", "null"] },
          },
          required: ["name", "schema"],
          additionalProperties: false,
        },
      },
      required: ["type", "json_schema"],
      additionalProperties: false,
    },
  ],
};

const costCeiling = { ...microUsd, exclusiveMinimum: 0, description: "Optional positive integer ceiling on the credit reservation, in micro-USD." };

const chatCompletionRequest = {
  type: "object",
  description: "Strict object: unknown fields are refused. Up to 36,000 bytes of JSON.",
  properties: {
    model: { type: "string", minLength: 1, maxLength: 100, description: "An exact public model ID from GET /api/sonnely/v1/models." },
    messages: { type: "array", items: chatMessage, minItems: 1, maxItems: 32 },
    max_tokens: { type: "integer", minimum: 1, maximum: 2048, description: "Output allowance. Defaults to 512." },
    max_cost_microusd: costCeiling,
    stream: { type: "boolean" },
    stream_options: {
      type: "object",
      properties: { include_usage: { type: "boolean", const: true } },
      required: ["include_usage"],
      additionalProperties: false,
      description: "Requires stream: true.",
    },
    provider: providerPolicy,
    tools: { type: "array", items: functionTool, minItems: 1, maxItems: 16 },
    tool_choice: {
      oneOf: [
        { type: "string", enum: ["auto", "none", "required"] },
        {
          type: "object",
          properties: { type: { type: "string", const: "function" }, function: { type: "object", properties: { name: { type: "string", pattern: "^[A-Za-z0-9_-]{1,64}$" } }, required: ["name"], additionalProperties: false } },
          required: ["type", "function"],
          additionalProperties: false,
        },
      ],
      description: "Requires tools.",
    },
    response_format: responseFormat,
  },
  required: ["model", "messages"],
  additionalProperties: false,
};

const receipt = {
  type: "object",
  properties: {
    version: { type: "string", const: "v1" },
    provider,
    requested_model: { type: "string" },
    reported_model: { type: "string" },
    provider_completion_id: { type: "string" },
    billing_reference: { type: "string" },
    charged_microusd: microUsd,
    cached_input_tokens: { type: "integer" },
    upstream_request_sha256: { type: "string", description: "SHA-256 hex of the exact upstream request body." },
    upstream_response_sha256: { type: "string", description: "SHA-256 hex of the upstream response body or stream bytes." },
    evidence: { type: "object", description: "Provider attestation evidence; the status field reports the outcome.", properties: { status: { type: "string" } }, required: ["status"] },
  },
  required: ["version", "provider", "requested_model", "provider_completion_id", "charged_microusd", "cached_input_tokens", "upstream_request_sha256", "upstream_response_sha256", "evidence"],
};

const chatCompletion = {
  type: "object",
  description: "The provider completion with the requested model ID, public usage totals and Sonnely settlement fields.",
  properties: {
    id: { type: "string" },
    object: { type: "string", const: "chat.completion" },
    created: { type: "number" },
    model: { type: "string" },
    choices: {
      type: "array",
      items: {
        type: "object",
        properties: {
          index: { type: "integer" },
          message: {
            type: "object",
            properties: {
              role: { type: "string", const: "assistant" },
              content: { type: ["string", "null"] },
              reasoning_content: { type: ["string", "null"] },
              tool_calls: { type: "array", items: toolCall },
            },
            required: ["role"],
          },
          finish_reason: { type: ["string", "null"] },
        },
        required: ["index", "message", "finish_reason"],
      },
    },
    usage,
    sonnely_request_id: { type: "string" },
    sonnely_provider: provider,
    sonnely_receipt: receipt,
  },
  required: ["id", "object", "created", "model", "choices", "usage", "sonnely_request_id", "sonnely_provider"],
};

const chatCompletionChunk = {
  type: "object",
  properties: {
    id: { type: "string" },
    object: { type: "string", const: "chat.completion.chunk" },
    created: { type: "number" },
    model: { type: "string" },
    choices: {
      type: "array",
      items: {
        type: "object",
        properties: {
          index: { type: "integer" },
          delta: {
            type: "object",
            properties: {
              role: { type: "string", const: "assistant" },
              content: { type: ["string", "null"] },
              reasoning_content: { type: ["string", "null"] },
            },
          },
          finish_reason: { type: ["string", "null"] },
        },
        required: ["index", "delta"],
      },
    },
    usage: { ...usage, type: ["object", "null"] },
    sonnely_receipt: receipt,
  },
  required: ["id", "object", "created", "model", "choices"],
};

const modelRoute = {
  type: "object",
  properties: {
    provider,
    upstream_model: { type: "string" },
    private_failover: { type: "boolean" },
    capabilities: {
      type: "object",
      properties: { tools: { type: "boolean" }, structured_outputs: { type: "boolean" } },
      required: ["tools", "structured_outputs"],
    },
    price_usd_per_million: {
      type: "object",
      properties: { input: { type: "number" }, cache: { type: "number" }, output: { type: "number" } },
      required: ["input", "cache", "output"],
    },
    agent: { type: "boolean" },
  },
  required: ["provider", "upstream_model", "private_failover", "capabilities", "price_usd_per_million", "agent"],
};

const modelList = {
  type: "object",
  properties: {
    object: { type: "string", const: "list" },
    data: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string", description: "The public model ID to send in requests." },
          object: { type: "string", const: "model" },
          created: { type: "integer" },
          owned_by: { type: "string" },
          sonnely: {
            type: "object",
            properties: {
              context_length: { type: "integer" },
              privacy_route: { type: "string" },
              routes: { type: "array", items: modelRoute, description: "Only the routes of currently configured providers are listed." },
            },
            required: ["context_length", "privacy_route", "routes"],
          },
        },
        required: ["id", "object", "created", "owned_by", "sonnely"],
      },
    },
  },
  required: ["object", "data"],
};

const catalogRoute = {
  type: "object",
  properties: {
    endpoint: { type: "string" },
    modelId: { type: "string" },
    input: { ...microUsd, description: "Micro-USD per million input tokens, or -1 when not applicable." },
    cache: { ...microUsd, description: "Micro-USD per million cached input tokens, or -1 when not applicable." },
    output: { ...microUsd, description: "Micro-USD per million output tokens, or -1 when not applicable." },
    request: { ...microUsd, description: "Micro-USD per request, or -1 when not applicable." },
    session: { ...microUsd, description: "Micro-USD per session, or -1 when not applicable." },
  },
  required: ["endpoint", "modelId", "input", "cache", "output", "request", "session"],
};

const catalogRow = {
  type: "object",
  properties: {
    provider: { type: "string" },
    upstreamId: { type: "string" },
    name: { type: "string" },
    route: { type: "string", description: "The provider privacy classification, for example private-tee." },
    context: { type: "integer" },
    workload: { type: "string" },
    summary: { type: "string" },
    mark: { type: "string" },
    routes: { type: "array", items: catalogRoute },
  },
  required: ["provider", "upstreamId", "name", "route", "context", "workload", "summary", "mark", "routes"],
};

const providerModels = {
  type: "object",
  properties: {
    providers: { type: "array", items: provider, description: "The providers currently configured for live inference." },
    catalog: { type: "array", items: catalogRow, description: "Full upstream inventories, including entries Sonnely lists for discovery only." },
    specialized: {
      type: "array",
      items: {
        allOf: [
          catalogRoute,
          { type: "object", properties: { provider: { type: "string" }, upstream_model: { type: "string" } }, required: ["provider", "upstream_model"] },
        ],
      },
    },
    realtime_model: { type: "string", description: "The upstream realtime transcription model ID, served over WebSocket at GET /api/sonnely/v1/realtime." },
  },
  required: ["providers", "catalog", "specialized", "realtime_model"],
};

const keyBudget = {
  cap_microusd: { ...microUsd, type: ["integer", "null"], description: "null means unlimited." },
  used_microusd: microUsd,
  remaining_microusd: { ...microUsd, type: ["integer", "null"], description: "null means unlimited." },
};
const keyStatus = {
  type: "object",
  properties: {
    data: {
      type: "object",
      properties: {
        prefix: { type: "string", description: "The key's display prefix; the secret is never stored or returned." },
        status: { type: "string", enum: ["Active", "Revoked"] },
        spendLimit: { ...microUsd, description: "Lifetime spend cap in micro-USD, or -1 when unlimited." },
        spent: { ...microUsd, description: "Lifetime spend in micro-USD." },
        name: { type: "string", description: "The key's display name." },
        expires_at_ms: { type: ["integer", "null"], description: "Expiration in Unix milliseconds, or null when the key has no expiry." },
        daily: {
          type: "object",
          properties: { ...keyBudget, resets_at: { type: "string", format: "date-time", description: "The next midnight UTC." } },
          required: ["cap_microusd", "used_microusd", "remaining_microusd", "resets_at"],
        },
        lifetime: {
          type: "object",
          properties: keyBudget,
          required: ["cap_microusd", "used_microusd", "remaining_microusd"],
        },
      },
      required: ["prefix", "status", "spendLimit", "spent", "name", "expires_at_ms", "daily", "lifetime"],
    },
  },
  required: ["data"],
};

const sonnelyFields = {
  model: { type: "string" },
  sonnely_request_id: { type: "string" },
  sonnely_provider: provider,
};

const passthrough = (description: string, properties: Record<string, unknown>, required: string[]) => ({
  type: "object",
  description: description + " The response is the provider's JSON with model, sonnely_request_id and sonnely_provider set by Sonnely.",
  properties: { ...properties, ...sonnelyFields },
  required: [...required, "model", "sonnely_request_id", "sonnely_provider"],
});

const embeddingsResponse = passthrough(
  "Embedding vectors as float arrays.",
  {
    object: { type: "string", const: "list" },
    data: { type: "array", items: { type: "object", properties: { object: { type: "string", const: "embedding" }, embedding: { type: "array", items: { type: "number" } }, index: { type: "integer" } }, required: ["object", "embedding", "index"] } },
    usage: { type: "object" },
  },
  ["object", "data"],
);

const rerankResponse = passthrough(
  "Document indexes and relevance scores.",
  {
    results: { type: "array", items: { type: "object", properties: { index: { type: "integer" }, relevance_score: { type: "number" }, document: { type: "object" } }, required: ["index", "relevance_score"] } },
  },
  ["results"],
);

const responsesResponse = passthrough(
  "A Responses API object.",
  {
    id: { type: "string" },
    object: { type: "string", const: "response" },
    output: { type: "array", items: { type: "object" } },
    status: { type: "string" },
  },
  ["id"],
);

const redactResponse = passthrough("The redacted text.", { redacted_text: { type: "string" } }, []);

const systemoneResponse = passthrough(
  "A System One decision object.",
  { id: { type: "string" }, object: { type: "string", const: "systemone.completion" }, output_text: { type: "string" } },
  ["id"],
);

const imageResponse = passthrough(
  "One base64-encoded image.",
  {
    created: { type: "integer" },
    data: { type: "array", items: { type: "object", properties: { b64_json: { type: "string" } }, required: ["b64_json"] } },
  },
  ["created", "data"],
);

const transcriptionResponse = passthrough("The transcribed or translated text.", { text: { type: "string" } }, ["text"]);

const convertResponse = passthrough(
  "The converted document as Markdown.",
  { document: { type: "object", properties: { md_content: { type: "string" } } } },
  [],
);

const batchState = {
  oneOf: [
    { type: "object", properties: { tag: { type: "string", const: "Empty" } }, required: ["tag"] },
    {
      type: "object",
      properties: {
        tag: { type: "string", const: "Running" },
        job: {
          type: "object",
          properties: {
            id: { type: "string" },
            filename: { type: "string" },
            createdAt: { type: "integer" },
            lastSentAt: { type: "integer" },
            inFlight: { type: "string" },
            attempt: { type: "string", description: "Identifies the in-flight send when a row is sending." },
            origin: { type: "string", enum: ["Current", "LegacyConsole", "LegacyGateway"], description: "Where the stored job was first created." },
            rows: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  customId: { type: "string" },
                  status: { type: "string", enum: ["Queued", "Sending", "Interrupted", "Succeeded", "Failed", "Blocked", "Review"] },
                  reference: { type: "string", description: "The latest request reference when known. An empty value means the row has no recorded reference." },
                },
                required: ["customId", "status", "reference"],
              },
            },
          },
          required: ["id", "filename", "createdAt", "lastSentAt", "inFlight", "attempt", "origin", "rows"],
        },
      },
      required: ["tag", "job"],
    },
  ],
};

const jsonContent = (schema: unknown) => ({ "application/json": { schema } });

const jsonRequest = (schema: unknown) => ({ required: true, content: jsonContent(schema) });

const multipartRequest = (properties: Record<string, unknown>, required: string[]) => ({
  required: true,
  content: {
    "multipart/form-data": {
      schema: { type: "object", properties: { model: { type: "string", description: "The endpoint's model ID. Defaults to the endpoint's documented model." }, ...properties }, required },
    },
  },
});

const jsonSuccess = (schema: unknown, headers: boolean = false) => ({
  description: "The served response.",
  content: jsonContent(schema),
  ...(headers ? { headers: requestIdHeaders } : {}),
});

const authedErrors = {
  "400": errorResponse("The request fields failed validation."),
  "401": errorResponse("The bearer key is missing, revoked or expired."),
  "402": errorResponse("The key, project or balance budget would be exceeded."),
  "404": errorResponse("The model is unavailable on this endpoint or provider."),
  "409": errorResponse("An Idempotency-Key payload conflict or a conflicting batch state."),
  "413": errorResponse("The request is too large."),
  "415": errorResponse("The wrong content type for this endpoint."),
  "502": errorResponse("The provider could not complete this request."),
  "503": errorResponse("Managed inference is awaiting provider activation."),
} as const;

const idempotencyParameter = {
  name: "Idempotency-Key",
  in: "header",
  required: false,
  schema: { type: "string", pattern: "^[a-zA-Z0-9_.:-]{8,128}$" },
  description: "A value unique to the operation, 8 to 128 letters, numbers, dots, underscores, colons or hyphens.",
};

const receiptParameter = {
  name: "X-Sonnely-Receipt",
  in: "header",
  required: false,
  schema: { type: "string", enum: ["v1"] },
  description: "Set to v1 to include sonnely_receipt in the completion or terminal stream event.",
};

const costField = { max_cost_microusd: costCeiling };

const specializedSecurity = [{ bearerAuth: [] }];
const batchSecurity = [{ bearerAuth: [] }, { cookieAuth: [] }];

const nullableInteger = { type: ["integer", "null"] };

const ledgerEntry = {
  type: "object",
  properties: {
    kind: { type: "string", enum: ["reserve", "release", "charge", "refund"] },
    amount_microusd: microUsd,
  },
  required: ["kind", "amount_microusd"],
};

const usageSettlement = {
  type: "object",
  description: "Append-only ledger facts for this request reference. held_microusd is reserved minus released; net_charged_microusd is charged minus refunded.",
  properties: {
    reserved_microusd: microUsd,
    released_microusd: microUsd,
    charged_microusd: microUsd,
    refunded_microusd: microUsd,
    net_charged_microusd: microUsd,
    held_microusd: microUsd,
    entries: { type: "array", items: ledgerEntry },
  },
  required: ["reserved_microusd", "released_microusd", "charged_microusd", "refunded_microusd", "net_charged_microusd", "held_microusd", "entries"],
};

const usageRow = {
  type: "object",
  description: "Metered request metadata visible to the authenticated usage-scoped key. Wallet addresses are never exposed.",
  properties: {
    id: { type: "string", description: "The metered request reference or video generation ID." },
    object: { type: "string", const: "usage_row" },
    time_ms: { type: "integer" },
    created_at: { type: "string", format: "date-time" },
    status: { type: "string", enum: ["complete", "failed", "pending", "unreported"] },
    model: { type: "string" },
    provider: { ...provider, enum: [...provider.enum, "nureta"] },
    key_id: { type: ["string", "null"] },
    key_name: { type: "string" },
    project_id: { type: ["string", "null"] },
    input_tokens: { type: "integer" },
    cached_input_tokens: nullableInteger,
    output_tokens: { type: "integer" },
    cost_microusd: microUsd,
    provider_duration_ms: nullableInteger,
    settlement: usageSettlement,
  },
  required: ["id", "object", "time_ms", "created_at", "status", "model", "provider", "key_id", "key_name", "project_id", "input_tokens", "cached_input_tokens", "output_tokens", "cost_microusd", "provider_duration_ms", "settlement"],
};

const usageTotals = {
  type: "object",
  description: "Totals for every matching row before pagination. Spend is net ledger charges after refunds. Held credit is outstanding ledger reserves.",
  properties: {
    requests: { type: "integer" },
    input_tokens: { type: "integer" },
    cached_input_tokens: { type: "integer" },
    output_tokens: { type: "integer" },
    spend_microusd: microUsd,
    held_microusd: microUsd,
  },
  required: ["requests", "input_tokens", "cached_input_tokens", "output_tokens", "spend_microusd", "held_microusd"],
};

const usageWindow = {
  type: "object",
  properties: {
    start_ms: { type: "integer", description: "Inclusive window start in Unix milliseconds. Defaults to 30 days before end_ms." },
    end_ms: { type: "integer", description: "Exclusive window end in Unix milliseconds. Defaults to the response time." },
    inclusive_end: { type: "boolean", const: false },
  },
  required: ["start_ms", "end_ms", "inclusive_end"],
};

const usageList = {
  type: "object",
  properties: {
    object: { type: "string", const: "list" },
    data: { type: "array", items: usageRow },
    has_more: { type: "boolean" },
    next_cursor: { type: ["string", "null"] },
    window: usageWindow,
    totals: usageTotals,
  },
  required: ["object", "data", "has_more", "next_cursor", "window", "totals"],
};

const usageExportDocument = {
  type: "object",
  properties: {
    object: { type: "string", const: "usage_export" },
    data: { type: "array", items: usageRow, description: "Every matching row in the complete window; there is no row cap." },
    window: usageWindow,
    totals: usageTotals,
  },
  required: ["object", "data", "window", "totals"],
};

const usageParameters = [
  { name: "start_ms", in: "query", schema: { type: "integer", minimum: 0 }, description: "Inclusive Unix-millisecond window start. Defaults to 30 days before end_ms." },
  { name: "end_ms", in: "query", schema: { type: "integer", minimum: 0 }, description: "Exclusive Unix-millisecond window end. Defaults to the response time." },
  { name: "key_id", in: "query", schema: { type: "string" }, description: "Narrow results to one visible key." },
  { name: "project", in: "query", schema: { type: "string" }, description: "Narrow results to one visible project ID." },
  { name: "status", in: "query", schema: { type: "string", enum: ["complete", "failed", "pending", "unreported"] } },
];

const specializedOperation = (summary: string, schema: unknown, response: unknown): Record<string, unknown> => ({
  post: {
    summary,
    security: specializedSecurity,
    parameters: [{ ...idempotencyParameter }],
    requestBody: jsonRequest(schema),
    responses: { "200": jsonSuccess(response, true), ...authedErrors },
  },
});

const embeddingsInput = {
  type: "object",
  properties: {
    model: { type: "string", description: "Qwen/Qwen3-Embedding-0.6B or nomic-embed-text." },
    input: { oneOf: [{ type: "string", minLength: 1, maxLength: 8192 }, { type: "array", items: { type: "string", minLength: 1, maxLength: 8192 }, minItems: 1, maxItems: 32 }] },
    encoding_format: { type: "string", enum: ["float", "base64"] },
    ...costField,
  },
  required: ["model", "input"],
  additionalProperties: false,
};

const rerankInput = {
  type: "object",
  properties: {
    model: { type: "string", description: "Qwen/Qwen3-Reranker-0.6B." },
    query: { type: "string", minLength: 1, maxLength: 4096 },
    documents: { type: "array", items: { type: "string", minLength: 1, maxLength: 8192 }, minItems: 1, maxItems: 16 },
    top_n: { type: "integer", minimum: 1, maximum: 16, description: "Return up to this many ranked results." },
    ...costField,
  },
  required: ["model", "query", "documents"],
  additionalProperties: false,
};

const responsesInput = {
  type: "object",
  properties: {
    model: { type: "string", description: "A public model ID with a Responses route. See GET /api/sonnely/v1/provider-models." },
    input: { type: "string", minLength: 1, maxLength: 32_000 },
    instructions: { type: "string", maxLength: 32_000 },
    store: { type: "boolean", const: false },
    stream: { type: "boolean", const: false },
    max_output_tokens: { type: "integer", minimum: 1, maximum: 4096 },
    ...costField,
  },
  required: ["model", "input"],
  additionalProperties: false,
};

const redactInput = {
  type: "object",
  properties: {
    model: { type: "string", description: "Defaults to pii-filter." },
    text: { type: "string", minLength: 1, maxLength: redactTextCharacters },
    ...costField,
  },
  required: ["text"],
  additionalProperties: false,
};

const systemoneInput = {
  type: "object",
  properties: {
    model: { type: "string", description: "Defaults to levanto/sage-2." },
    state: { type: "string", minLength: 1, maxLength: 32_000 },
    questions: {
      type: "object",
      description: "One to eight named noul questions.",
      additionalProperties: {
        type: "object",
        properties: { type: { type: "string", const: "noul" }, instructions: {} },
        required: ["type"],
      },
    },
    ...costField,
  },
  required: ["state", "questions"],
  additionalProperties: false,
};

const imageSizeField = { type: "string", pattern: imageSizePatternSource, description: imageSizeDescription };

const imageInput = {
  type: "object",
  properties: {
    model: { type: "string", description: "black-forest-labs/FLUX.2-klein-4B." },
    prompt: { type: "string", minLength: 1, maxLength: 4096 },
    size: imageSizeField,
    n: { type: "integer", const: 1 },
    ...costField,
  },
  required: ["model", "prompt"],
  additionalProperties: false,
};

const speechInput = {
  type: "object",
  properties: {
    model: { type: "string", description: "voxtral-tts." },
    input: { type: "string", minLength: 1, maxLength: 4096, description: "The text to speak, up to 1,000 characters for the serving provider." },
    voice: { type: "string", maxLength: 80, description: "Defaults to neutral_female." },
    response_format: { type: "string", enum: ["mp3", "wav"] },
    ...costField,
  },
  required: ["model", "input"],
  additionalProperties: false,
};

const multipartOperation = (summary: string, properties: Record<string, unknown>, required: string[], response: unknown): Record<string, unknown> => ({
  post: {
    summary,
    security: specializedSecurity,
    parameters: [{ ...idempotencyParameter }],
    requestBody: multipartRequest(properties, required),
    responses: { "200": jsonSuccess(response, true), ...authedErrors },
  },
});

const fileField = { type: "string", format: "binary", description: `Up to ${multipartFileLimitLabel} per file.` };
const audioFileField = { ...fileField, description: audioTranslationUploadDescription };

const videoModel = { type: "string", enum: ["seahorse-480p", "seahorse-720p", "seahorse-1080p"], description: "The video generation model. Defaults to seahorse-480p." };
const videoSeconds = { type: "integer", enum: [5, 8, 10, 12, 15], description: "Clip duration in seconds. Defaults to 5." };
const videoQuoteInput = {
  type: "object",
  properties: { model: videoModel, seconds: videoSeconds },
  additionalProperties: false,
};
const videoGenerationInput = {
  type: "object",
  properties: {
    model: videoModel,
    seconds: videoSeconds,
    prompt: { type: "string", minLength: 1, maxLength: 2000 },
    max_cost_microusd: { ...microUsd, minimum: 1, description: "Required ceiling for the current marked-up generation quote." },
  },
  required: ["prompt", "max_cost_microusd"],
  additionalProperties: false,
};
const videoGeneration = {
  type: "object",
  properties: {
    object: { type: "string", const: "video.generation" },
    id: { type: "string" },
    status: { type: "string", enum: ["pending", "review", "ready", "failed", "expired"] },
    model: videoModel,
    seconds: videoSeconds,
    created_at: { type: "integer", description: "Creation time in Unix milliseconds." },
    max_cost_microusd: microUsd,
    charge_microusd: microUsd,
    poll_url: { type: "string" },
    media_url: { type: "string" },
    expires_at: { type: "integer", description: "Media expiry in Unix milliseconds." },
  },
  required: ["object", "id", "status", "created_at", "model", "seconds", "max_cost_microusd", "poll_url"],
};
const videoQuote = {
  type: "object",
  properties: {
    object: { type: "string", const: "video.generation.quote" },
    model: videoModel,
    seconds: videoSeconds,
    max_cost_microusd: microUsd,
  },
  required: ["object", "model", "seconds", "max_cost_microusd"],
};
const videoRefParameter = {
  name: "ref",
  in: "path",
  required: true,
  schema: { type: "string", pattern: "^vid_[a-f0-9]{32}$" },
};
const videoErrors = {
  "400": errorResponse("The prompt, model, duration, price ceiling, or Idempotency-Key failed validation."),
  "401": errorResponse("The bearer key is missing, revoked or expired."),
  "402": errorResponse("The key, project or balance budget would be exceeded."),
  "403": errorResponse("Current terms or wallet age confirmation is required."),
  "404": errorResponse("The originating active inference key is required, or the generation no longer exists."),
  "409": errorResponse("The current price exceeds max_cost_microusd, or the Idempotency-Key names a different generation."),
  "415": errorResponse("Send application/json."),
  "503": errorResponse("Video generation is unavailable."),
} as const;

export const openApiDocument = {
  openapi: "3.1.0",
  info: {
    title: "Sonnely Inference API",
    version: "0.1.6",
    description:
      "Confidential inference over OpenAI-compatible endpoints. Use a Sonnely API key as the bearer token for authenticated requests. Inference settles against workspace credits in micro-USD. Successful metered HTTP inference responses include X-Sonnely-Request-Id and X-Sonnely-Provider. Errors use the OpenAI error shape.",
  },
  servers: [{ url: "https://sonnely.com" }],
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", description: "A Sonnely API key created in the console." },
      cookieAuth: { type: "apiKey", in: "cookie", name: "sonnely_session", description: "The signed-in console session." },
    },
    schemas: {
      Error: errorShape,
      Usage: usage,
      ChatMessage: chatMessage,
      ChatCompletionRequest: chatCompletionRequest,
      ChatCompletion: chatCompletion,
      ChatCompletionChunk: chatCompletionChunk,
      Receipt: receipt,
      ModelList: modelList,
      ProviderModels: providerModels,
      KeyStatus: keyStatus,
      VideoGenerationInput: videoGenerationInput,
      VideoGeneration: videoGeneration,
      VideoQuote: videoQuote,
      UsageRow: usageRow,
      UsageList: usageList,
      UsageExport: usageExportDocument,
      BatchState: batchState,
    },
  },
  paths: {
    "/api/sonnely/v1/models": {
      get: {
        summary: "List the public chat model IDs and their currently configured routes.",
        security: [],
        responses: {
          "200": { description: "The model list in the OpenAI shape.", content: jsonContent({ $ref: "#/components/schemas/ModelList" }) },
        },
      },
    },
    "/api/sonnely/v1/provider-models": {
      get: {
        summary: "Return the full upstream provider inventories and the specialized endpoint mappings.",
        security: [],
        responses: {
          "200": { description: "The provider inventory.", content: jsonContent({ $ref: "#/components/schemas/ProviderModels" }) },
        },
      },
    },
    "/api/sonnely/v1/key": {
      get: {
        summary: "Report the authenticated key's prefix, status and lifetime spend.",
        security: specializedSecurity,
        responses: {
          "200": { description: "The key status.", content: jsonContent({ $ref: "#/components/schemas/KeyStatus" }) },
          "401": errorResponse("A valid bearer key is required."),
        },
      },
    },
    "/api/sonnely/v1/usage": {
      get: {
        summary: "List metered usage visible to a usage-scoped bearer key.",
        description: "Requires a key with the usage scope. A project key reads only its project; a workspace key reads rows charged to its wallet plus rows in projects where that wallet is a member. start_ms is inclusive and end_ms is exclusive. Totals cover the complete filtered window before cursor pagination.",
        security: specializedSecurity,
        parameters: [
          ...usageParameters,
          { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 500, default: 100 } },
          { name: "cursor", in: "query", schema: { type: "string" }, description: "The next_cursor value from the previous page, with unchanged filters and window." },
        ],
        responses: {
          "200": { description: "One page of usage rows.", content: jsonContent({ $ref: "#/components/schemas/UsageList" }) },
          "400": errorResponse("The window, status, limit or cursor is invalid."),
          "401": errorResponse("The bearer key is missing, revoked or expired."),
          "402": errorResponse("The key does not have the usage scope."),
          "403": errorResponse("The key owner's API access is suspended."),
        },
      },
    },
    "/api/sonnely/v1/usage/export": {
      get: {
        summary: "Download every visible usage row in a complete reconciliation window.",
        description: "The same authorization, filters and row shape as GET /api/sonnely/v1/usage, without cursor pagination or an arbitrary row cap. Each row carries its reserve, release, charge and refund ledger facts.",
        security: specializedSecurity,
        parameters: usageParameters,
        responses: {
          "200": {
            description: "The complete usage export as a JSON attachment.",
            content: jsonContent({ $ref: "#/components/schemas/UsageExport" }),
            headers: { "Content-Disposition": { description: "attachment; filename=sonnely-usage-export-<date>.json", schema: { type: "string" } } },
          },
          "400": errorResponse("The window or status is invalid."),
          "401": errorResponse("The bearer key is missing, revoked or expired."),
          "402": errorResponse("The key does not have the usage scope."),
          "403": errorResponse("The key owner's API access is suspended."),
        },
      },
    },
    "/api/sonnely/v1/chat/completions": {
      post: {
        summary: "Create a chat completion or a server-sent event stream.",
        security: specializedSecurity,
        parameters: [{
          ...idempotencyParameter,
          description: idempotencyParameter.description + " On chat completions, supplying it makes a successful response of up to 2 MiB eligible for replay for 24 hours. Retries require the same valid bearer key, payload, and receipt option.",
        }, receiptParameter],
        requestBody: jsonRequest({ $ref: "#/components/schemas/ChatCompletionRequest" }),
        responses: {
          "200": {
            description: "The completion, or an SSE stream when stream is true.",
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/ChatCompletion" } },
              "text/event-stream": { schema: { $ref: "#/components/schemas/ChatCompletionChunk" } },
            },
            headers: {
              ...requestIdHeaders,
              "Idempotency-Replayed": { schema: { type: "string", enum: ["true"] } },
            },
          },
          ...authedErrors,
          "409": errorResponse("The key's request is still running or the original request did not match."),
          "503": errorResponse("Managed inference is unavailable, or the original keyed outcome could not be replayed safely."),
        },
      },
    },
    "/api/sonnely/v1/realtime": {
      get: {
        summary: "Open a realtime transcription session over a WebSocket upgrade.",
        description:
          "The request must be a WebSocket upgrade carrying `model=" + realtimeModelId + "` as its only parameter. " +
          "Authentication uses a Sonnely API key as a bearer token, or the signed-in console session for same-origin browser clients. " +
          "Once upgraded, the client sends JSON frames: `input_audio_buffer.append` frames whose `audio` is base64 mono 16 kHz PCM16, " +
          "up to 30 seconds of audio in total, then one `input_audio_buffer.commit`. Sonnely answers `session.created` with the request reference, " +
          "forwards `transcription.delta` frames as the provider produces them, and closes with `transcription.done` or an `error` frame. " +
          "A session reserves the full-session price when it opens and settles the proportion of that price the committed audio duration represents; " +
          "a session abandoned before commit is not charged.",
        security: specializedSecurity,
        parameters: [
          {
            name: "model",
            in: "query",
            required: true,
            schema: { type: "string", const: realtimeModelId },
            description: "The realtime transcription model. The native transcription protocol is the only intent.",
          },
        ],
        responses: {
          "101": { description: "The WebSocket upgrade is complete; the session runs as JSON frames on the socket." },
          "400": errorResponse("The model parameter is missing or names another model."),
          "401": errorResponse("A valid bearer key or signed-in console session is required."),
          "402": errorResponse("The workspace cannot cover the session reserve."),
          "403": errorResponse("The realtime origin does not match this site."),
          "426": errorResponse("Use a WebSocket upgrade for realtime audio."),
          "502": errorResponse("The realtime provider is unavailable. Nothing was served, so nothing was charged."),
        },
      },
    },
    "/api/sonnely/v1/videos/generations/quote": {
      post: {
        summary: "Quote the current marked-up price for an asynchronous video generation.",
        security: specializedSecurity,
        requestBody: jsonRequest(videoQuoteInput),
        responses: { "200": jsonSuccess(videoQuote), ...videoErrors },
      },
    },
    "/api/sonnely/v1/videos/generations": {
      post: {
        summary: "Create an asynchronous video generation.",
        description: "The accepted price is reserved immediately. The response is the machine job projection, not a completed video. Poll poll_url until ready, failed, review or expired. Idempotency-Key is required and repeats return the same generation projection.",
        security: specializedSecurity,
        parameters: [{ ...idempotencyParameter, required: true, description: "Required. A value unique to this generation; repeating it with the same canonical generation returns the same job." }],
        requestBody: jsonRequest({ $ref: "#/components/schemas/VideoGenerationInput" }),
        responses: {
          "202": { description: "The generation was accepted or already exists.", content: jsonContent({ $ref: "#/components/schemas/VideoGeneration" }) },
          ...videoErrors,
        },
      },
    },
    "/api/sonnely/v1/videos/generations/{ref}": {
      get: {
        summary: "Read the current asynchronous video generation state.",
        security: specializedSecurity,
        parameters: [videoRefParameter],
        responses: {
          "200": { description: "The generation projection.", content: jsonContent({ $ref: "#/components/schemas/VideoGeneration" }) },
          "401": errorResponse("The bearer key is missing, revoked or expired."),
          "404": errorResponse("The originating active inference key is required, or the generation no longer exists."),
        },
      },
    },
    "/api/sonnely/v1/videos/generations/{ref}/media": {
      get: {
        summary: "Download a ready video artifact with HTTP range support.",
        security: specializedSecurity,
        parameters: [videoRefParameter],
        responses: {
          "200": { description: "The complete MP4 artifact.", content: { "video/mp4": { schema: { type: "string", format: "binary" } } } },
          "206": { description: "The requested byte range of the MP4 artifact.", content: { "video/mp4": { schema: { type: "string", format: "binary" } } } },
          "401": errorResponse("The bearer key is missing, revoked or expired."),
          "404": errorResponse("The generation is not ready, requires a different originating key, or its media expired."),
          "416": errorResponse("The requested byte range is unavailable."),
        },
      },
    },
    "/api/sonnely/v1/embeddings": specializedOperation("Create embeddings for one string or an array of strings.", embeddingsInput, embeddingsResponse),
    "/api/sonnely/v1/rerank": specializedOperation("Rank documents against a query.", rerankInput, rerankResponse),
    "/api/sonnely/v1/responses": specializedOperation("Create a single-turn Responses API object.", responsesInput, responsesResponse),
    "/api/sonnely/v1/redact": specializedOperation("Redact sensitive information from text.", redactInput, redactResponse),
    "/api/sonnely/v1/systemone": specializedOperation("Score named noul questions against a decision state.", systemoneInput, systemoneResponse),
    "/api/sonnely/v1/images/generations": specializedOperation("Generate one image from a prompt.", imageInput, imageResponse),
    "/api/sonnely/v1/images/edits": multipartOperation("Edit an uploaded image with a prompt.", { image: fileField, prompt: { type: "string", minLength: 1, maxLength: 4096 }, size: imageSizeField, ...costField }, ["image", "prompt"], imageResponse),
    "/api/sonnely/v1/audio/speech": {
      post: {
        summary: "Synthesize speech from text.",
        security: specializedSecurity,
        parameters: [{ ...idempotencyParameter }],
        requestBody: jsonRequest(speechInput),
        responses: {
          "200": {
            description: "The synthesized audio as binary data.",
            content: { "audio/mpeg": { schema: { type: "string", format: "binary" } }, "audio/wav": { schema: { type: "string", format: "binary" } } },
            headers: requestIdHeaders,
          },
          ...authedErrors,
        },
      },
    },
    "/api/sonnely/v1/audio/transcriptions": multipartOperation("Transcribe an audio file.", { file: fileField, ...costField }, ["file"], transcriptionResponse),
    "/api/sonnely/v1/audio/translations": multipartOperation("Translate audio into English text.", { file: audioFileField, ...costField }, ["file"], transcriptionResponse),
    "/api/sonnely/v1/convert/file": multipartOperation("Convert one PDF into Markdown with OCR for scans.", { files: { ...fileField, description: `One PDF up to ${multipartFileLimitLabel}.` }, ...costField }, ["files"], convertResponse),
    "/api/sonnely/batch": {
      post: {
        summary: "Create the server-owned workspace batch job, replacing any job under a different ID.",
        security: batchSecurity,
        requestBody: jsonRequest({
          type: "object",
          properties: {
            id: { type: "string" },
            filename: { type: "string" },
            customIds: { type: "array", items: { type: "string", minLength: 1 }, minItems: 1, maxItems: 200, description: "1 to 200 non-empty custom IDs; repeats keep their first row." },
          },
        }),
        responses: {
          "200": jsonSuccess({ type: "object", properties: { ok: { type: "boolean", const: true }, job: { type: "string" } }, required: ["ok", "job"] }),
          "401": errorResponse("The bearer key is missing, revoked or expired."),
          "409": errorResponse("The same batch job is already recorded, or the rows do not fit."),
          "415": errorResponse("Send application/json."),
        },
      },
      get: {
        summary: "Read the server-owned batch job state.",
        security: batchSecurity,
        responses: {
          "200": { description: "The batch state.", content: jsonContent({ $ref: "#/components/schemas/BatchState" }) },
          "401": errorResponse("The bearer key is missing, revoked or expired."),
        },
      },
      delete: {
        summary: "Clear the running batch job.",
        security: batchSecurity,
        parameters: [{ name: "job_id", in: "query", schema: { type: "string" }, description: "The selected job. Required for a console session. With a bearer key, omission selects the current job." }],
        responses: {
          "200": jsonSuccess({ type: "object", properties: { ok: { type: "boolean", const: true } }, required: ["ok"] }),
          "401": errorResponse("The bearer key is missing, revoked or expired."),
          "409": errorResponse("The selected batch job is no longer running."),
        },
      },
    },
    "/api/sonnely/batch/interrupt": {
      post: {
        summary: "Mark the in-flight row interrupted so it can be sent again.",
        security: batchSecurity,
        requestBody: jsonRequest({ type: "object", properties: { customId: { type: "string" }, jobId: { type: "string" }, attempt: { type: "string" } }, required: ["customId"] }),
        responses: {
          "200": jsonSuccess({ type: "object", properties: { ok: { type: "boolean", const: true } }, required: ["ok"] }),
          "401": errorResponse("The bearer key is missing, revoked or expired."),
          "409": errorResponse("That row is not in flight."),
          "415": errorResponse("Send application/json."),
        },
      },
    },
    "/api/sonnely/batch/chat": {
      post: {
        summary: "Serve one non-streaming batch row as a chat completion.",
        description: "Requires the signed-in console session or a batch-scoped bearer key, the X-Sonnely-Batch-Wallet header matching the credential's workspace wallet, and an Idempotency-Key of the form batch:<uuidv4>:<row index>. The server begins and settles that row in its job before answering.",
        security: batchSecurity,
        parameters: [
          {
            name: "Idempotency-Key",
            in: "header",
            required: true,
            schema: { type: "string", pattern: "^batch:[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}:\\d+$" },
            description: "The row checkpoint key: batch:<job uuidv4>:<row index>.",
          },
          {
            name: "X-Sonnely-Batch-Wallet",
            in: "header",
            required: true,
            schema: { type: "string" },
            description: "The workspace wallet the batch credential belongs to.",
          },
        ],
        requestBody: jsonRequest({ ...chatCompletionRequest, description: "A chat completion request. Streaming rows are refused." }),
        responses: {
          "200": { description: "The row completion.", content: jsonContent({ $ref: "#/components/schemas/ChatCompletion" }), headers: requestIdHeaders },
          ...authedErrors,
        },
      },
    },
  },
};
