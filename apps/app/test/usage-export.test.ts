// spec/app/usage.md, "Rows are never removed and settled rows never change"
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Layer, Scheduler } from "effect";
import { HttpRouter, HttpServer } from "effect/http";
import { afterEach, describe, expect, it } from "vitest";
import * as Admin from "../gen/app__admin.effect.vibe";
import * as Ledger from "../gen/app__billing__ledger.effect.vibe";
import * as WorkspaceKeys from "../gen/app__keys.effect.vibe";
import * as Session from "../gen/app__session.effect.vibe";
import * as Teams from "../gen/app__teams.effect.vibe";
import * as Usage from "../gen/app__usage.effect.vibe";
import { usageApi } from "../src/api/usage.vibe";
import { sessionDigest } from "../src/api/session/signin.ts";
import { store } from "../src/serve.vibe";

const walletA = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";
const walletB = "DjVE6JNiYq52M37YLBjLvDSMaVG9eRQFRkPRCPwdJnn";
const walletSuspended = "7vMsoUT2BWatFweudnQM1xedRLKEJgM8v4z2o2o9c2g";
const tokenA = "usage-export-session-a";
const usageToken = "usage-api-usage-token";
const inferenceToken = "usage-api-inference-token";
const revokedToken = "usage-api-revoked-token";
const suspendedToken = "usage-api-suspended-token";
const projectToken = "usage-api-project-token";
const cleanups: Array<() => void | Promise<void>> = [];

function row(id: string, wallet: string, status: Usage.Row["status"], time: number, overrides: Partial<Usage.Row> = {}): Usage.Row {
  return {
    id, time, keyName: "key", keyId: "key-usage", project: "", wallet, model: "deepseek-ai/DeepSeek-V4.1",
    provider: "NearAI", input: 10, output: 5, cached: -1, cost: 100, providerMs: 40, status,
    ...overrides,
  };
}

function key(id: string, token: string, wallet: string, scopes: string[], status = "Active", project = "") {
  return {
    id,
    label: id,
    prefix: "sonnely_live_" + id,
    hash: createHash("sha256").update(token).digest("hex"),
    wallet,
    project,
    scopes,
    cap: 0,
    dailyCap: 0,
    expiresAt: 0,
    status,
    createdAt: 1,
    lastUsedAt: 0,
    spent: 0,
    dayKey: "",
    daySpent: 0,
  };
}


function baseRows(now: number) {
  return [
    row("settled-recent", walletA, "Complete", now - 86_400_000),
    row("settled-old", walletA, "Complete", now - 45 * 86_400_000),
    { ...row("held", walletA, "Pending", now - 1000), input: 0, output: 0, providerMs: -1 },
    row("failed", walletA, "Failed", now - 2000),
    row("other-wallet", walletB, "Complete", now - 1000),
  ];
}

function bulkRows(count: number, now: number) {
  return Array.from({ length: count }, (_, index) =>
    row("bulk-" + String(index).padStart(3, "0"), walletA, "Complete", now - 1000 - index),
  );
}

function makeApp(options: { rows?: unknown[]; teams?: unknown[]; publicRows?: boolean } = {}) {
  const dir = mkdtempSync(join(process.cwd(), ".tmp-usage-export-"));
  cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
  const now = Date.now();
  const windowStart = now - 60_000;
  const rows = options.publicRows
    ? Array.from({ length: 101 }, (_, index) => row("base-" + String(index).padStart(3, "0"), walletA, index === 0 ? "Pending" : "Complete", windowStart + index,
      index === 0 ? { input: 0, output: 0, providerMs: -1 } : {}))
    : baseRows(now);
  if (options.publicRows) {
    rows.push(
      row("held", walletA, "Pending", windowStart + 120, { input: 0, output: 0, providerMs: -1 }),
      row("project-a", walletB, "Complete", windowStart + 130, { keyId: "key-project", project: "proj-a" }),
      row("project-b", walletB, "Complete", windowStart + 131, { keyId: "key-outside", project: "proj-b" }),
      row("other-wallet", walletB, "Complete", windowStart + 132, { keyId: "key-other" }),
      row("outside-window", walletA, "Complete", windowStart - 120_000),
    );
  }
  writeFileSync(join(dir, "session"), JSON.stringify({
    challenges: [],
    logins: [
      { digest: sessionDigest(tokenA), nonce: "nonce", wallet: walletA, createdAt: 1, expiresAt: now + 60_000, state: "LoginActive" },
    ],
  }));
  writeFileSync(join(dir, "usage"), JSON.stringify({ rows: options.rows ?? rows }));
  writeFileSync(join(dir, "workspace-keys"), JSON.stringify({
    keys: [
      key("key-usage", usageToken, walletA, ["usage"]),
      key("key-inference", inferenceToken, walletA, ["inference"]),
      key("key-revoked", revokedToken, walletA, ["usage"], "Revoked"),
      key("key-suspended", suspendedToken, walletSuspended, ["usage"]),
      key("key-project", projectToken, walletA, ["usage"], "Active", "proj-a"),
    ],
    refundRefs: [],
  }));
  writeFileSync(join(dir, "billing-ledger"), JSON.stringify({
    balance: 1294,
    entries: [
      { wallet: walletA, kind: "Credit", detail: "deposit", amount: 1000 },
      { wallet: walletA, kind: "Reserve", detail: "held", amount: 100 },
      { wallet: walletA, kind: "Reserve", detail: "base-000", amount: 100 },
      { wallet: walletA, kind: "Release", detail: "base-000", amount: 100 },
      { wallet: walletA, kind: "Charge", detail: "base-000", amount: 90 },
      { wallet: walletA, kind: "Refund", detail: "base-000", amount: 5 },
      { wallet: walletB, kind: "Credit", detail: "deposit-b", amount: 500 },
      { wallet: walletB, kind: "Reserve", detail: "base-000", amount: 21 },
    ],
  }));
  writeFileSync(join(dir, "teams"), JSON.stringify({
    releaseRefs: [],
    teams: options.teams ?? [{
      id: "team-a",
      name: "A team",
      members: [{ wallet: walletA, role: "Owner" }],
      invites: [],
      projects: [{ id: "proj-a", name: "A project", budget: 10000, spent: 0, archived: false }],
    }],
  }));
  writeFileSync(join(dir, "admin"), JSON.stringify({
    ops: { roster: [] },
    records: [{ id: walletSuspended, subject: "User", status: "Suspended", usage: 0 }],
    audit: [],
  }));
  const scheduler = Layer.succeed(Scheduler.Scheduler, new Scheduler.MixedScheduler("sync"));
  const state = Layer.provideMerge(
    Layer.mergeAll(Usage.stored("usage"), Session.stored("session"), WorkspaceKeys.stored("workspace-keys"), Ledger.stored("billing-ledger"), Teams.stored("teams"), Admin.stored("admin")),
    store(dir),
  );
  const appLayer = Layer.provideMerge(usageApi, state).pipe(
    Layer.provide(HttpServer.layerServices),
    Layer.provideMerge(scheduler),
  );
  const app = HttpRouter.toWebHandler(appLayer);
  cleanups.push(() => app.dispose());
  return { handler: app.handler, now, windowStart };
}

function bearer(token: string) {
  return { authorization: "Bearer " + token };
}

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

describe("usage-max export", () => {
  it("downloads only the requesting wallet's settled rows inside the requested range", async () => {
    const { handler } = makeApp();
    const response = await handler(new Request("http://localhost/api/sonnely/usage-max?days=30", { headers: { cookie: "sonnely_session=" + tokenA } }));
    const body = await response.json() as { rows: { id: string }[] };
    expect({
      status: response.status,
      disposition: response.headers.get("content-disposition"),
      ids: body.rows.map((r) => r.id),
    }).toEqual({
      status: 200,
      disposition: "attachment; filename=\"sonnely-usage-max-" + new Date().toISOString().slice(0, 10) + ".json\"",
      ids: ["settled-recent"],
    });
  });

  it("posts the same export and refuses anonymous readers", async () => {
    const { handler } = makeApp();
    const posted = await handler(new Request("http://localhost/api/sonnely/usage-max", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: "sonnely_session=" + tokenA },
      body: JSON.stringify({ token: "collector-key", device: "device", days: 90 }),
    }));
    const body = await posted.json() as { rows: { id: string }[] };
    const anon = await handler(new Request("http://localhost/api/sonnely/usage-max"));
    expect({ status: posted.status, ids: body.rows.map((r) => r.id), anonStatus: anon.status }).toEqual({ status: 200, ids: ["settled-recent", "settled-old"], anonStatus: 401 });
  });
});

// spec/app/usage.md, "Story: Reconcile usage by API key"
describe("public usage API", () => {
  it("pages more than one hundred rows while totals cover the complete filtered window", async () => {
    const { handler, now, windowStart } = makeApp({ publicRows: true });
    const query = "start_ms=" + windowStart + "&end_ms=" + (now + 60_000) + "&key_id=key-usage&limit=100";
    const firstResponse = await handler(new Request("http://localhost/api/sonnely/v1/usage?" + query, { headers: bearer(usageToken) }));
    const first = await firstResponse.json() as { data: { id: string; wallet?: string }[]; has_more: boolean; next_cursor: string; totals: { requests: number; held_microusd: number; spend_microusd: number } };
    const secondResponse = await handler(new Request("http://localhost/api/sonnely/v1/usage?limit=100&cursor=" + encodeURIComponent(first.next_cursor), { headers: bearer(usageToken) }));
    const second = await secondResponse.json() as { data: { id: string }[]; has_more: boolean; next_cursor: string | null; totals: typeof first.totals };
    const conflictingWindow = await handler(new Request("http://localhost/api/sonnely/v1/usage?end_ms=1&cursor=" + encodeURIComponent(first.next_cursor), { headers: bearer(usageToken) }));
    const conflictingFilter = await handler(new Request("http://localhost/api/sonnely/v1/usage?key_id=key-other&cursor=" + encodeURIComponent(first.next_cursor), { headers: bearer(usageToken) }));
    expect({
      firstStatus: firstResponse.status,
      firstCount: first.data.length,
      secondStatus: secondResponse.status,
      secondCount: second.data.length,
      conflictStatuses: [conflictingWindow.status, conflictingFilter.status],
      hasMore: [first.has_more, second.has_more],
      nextCursor: second.next_cursor,
      totals: first.totals,
      secondTotalsMatch: JSON.stringify(first.totals) === JSON.stringify(second.totals),
      walletLeaked: first.data.some((entry) => "wallet" in entry),
    }).toEqual({
      firstStatus: 200,
      firstCount: 100,
      secondStatus: 200,
      secondCount: 2,
      conflictStatuses: [400, 400],
      hasMore: [true, false],
      nextCursor: null,
      totals: { requests: 102, input_tokens: 1000, cached_input_tokens: 0, output_tokens: 500, spend_microusd: 85, held_microusd: 100 },
      secondTotalsMatch: true,
      walletLeaked: false,
    });
  });

  it("returns unsettled rows with append-only reserve, release, charge and refund truth", async () => {
    const { handler, now, windowStart } = makeApp({ publicRows: true });
    const response = await handler(new Request("http://localhost/api/sonnely/v1/usage?start_ms=" + windowStart + "&end_ms=" + (now + 60_000) + "&key_id=key-usage&limit=1", { headers: bearer(usageToken) }));
    const page = await response.json() as { data: Array<{ id: string; status: string; settlement: { net_charged_microusd: number; held_microusd: number; entries: { kind: string; amount_microusd: number }[] } }> };
    const heldResponse = await handler(new Request("http://localhost/api/sonnely/v1/usage?start_ms=" + windowStart + "&end_ms=" + (now + 60_000) + "&key_id=key-usage&status=pending", { headers: bearer(usageToken) }));
    const heldPage = await heldResponse.json() as typeof page;
    const summarize = (entry: (typeof page.data)[number]) => ({ id: entry.id, status: entry.status, settlement: entry.settlement });
    expect({
      first: summarize(page.data[0]),
      held: summarize(heldPage.data[1]),
    }).toEqual({
      first: {
        id: "base-000",
        status: "pending",
        settlement: {
          reserved_microusd: 100,
          released_microusd: 100,
          charged_microusd: 90,
          refunded_microusd: 5,
          net_charged_microusd: 85,
          held_microusd: 0,
          entries: [
            { kind: "reserve", amount_microusd: 100 },
            { kind: "release", amount_microusd: 100 },
            { kind: "charge", amount_microusd: 90 },
            { kind: "refund", amount_microusd: 5 },
          ],
        },
      },
      held: {
        id: "held",
        status: "pending",
        settlement: {
          reserved_microusd: 100,
          released_microusd: 0,
          charged_microusd: 0,
          refunded_microusd: 0,
          net_charged_microusd: 0,
          held_microusd: 100,
          entries: [{ kind: "reserve", amount_microusd: 100 }],
        },
      },
    });
  });

  it("exports every matching row without the legacy hundred-row cap", async () => {
    const { handler, now, windowStart } = makeApp({ publicRows: true });
    const response = await handler(new Request("http://localhost/api/sonnely/v1/usage/export?start_ms=" + windowStart + "&end_ms=" + (now + 60_000) + "&key_id=key-usage", { headers: bearer(usageToken) }));
    const body = await response.json() as { object: string; data: { id: string; status: string }[] };
    expect({
      status: response.status,
      disposition: response.headers.get("content-disposition"),
      count: body.data.length,
      includesHeld: body.data.some((entry) => entry.id === "held" && entry.status === "pending"),
    }).toEqual({
      status: 200,
      disposition: "attachment; filename=\"sonnely-usage-export-" + new Date().toISOString().slice(0, 10) + ".json\"",
      count: 102,
      includesHeld: true,
    });
  });

  it("refuses inference-only, revoked, missing and suspended keys with the public error shape", async () => {
    const { handler } = makeApp({ publicRows: true });
    const statuses = await Promise.all([inferenceToken, revokedToken, suspendedToken, "missing"].map(async (token) => {
      const response = await handler(new Request("http://localhost/api/sonnely/v1/usage", { headers: bearer(token) }));
      const body = await response.json() as { error: { message: string; type: string; param: null; code: null } };
      return { status: response.status, error: body.error };
    }));
    expect(statuses).toEqual([
      { status: 402, error: { message: "The key cannot use this endpoint.", type: "insufficient_quota", param: null, code: null } },
      { status: 401, error: { message: "The key is missing or revoked.", type: "invalid_request_error", param: null, code: null } },
      { status: 403, error: { message: "This account's API access is suspended.", type: "invalid_request_error", param: null, code: null } },
      { status: 401, error: { message: "The key is missing or revoked.", type: "invalid_request_error", param: null, code: null } },
    ]);
  });

  it("keeps workspace keys inside console visibility and project keys inside their project", async () => {
    const { handler, now, windowStart } = makeApp({ publicRows: true });
    const query = "start_ms=" + windowStart + "&end_ms=" + (now + 60_000) + "&limit=500";
    const workspaceResponse = await handler(new Request("http://localhost/api/sonnely/v1/usage?" + query, { headers: bearer(usageToken) }));
    const workspace = await workspaceResponse.json() as { data: { id: string }[] };
    const projectResponse = await handler(new Request("http://localhost/api/sonnely/v1/usage?" + query, { headers: bearer(projectToken) }));
    const project = await projectResponse.json() as { data: { id: string }[] };
    const workspaceIds = workspace.data.map((entry) => entry.id);
    expect({
      workspaceIncludesProjectA: workspaceIds.includes("project-a"),
      workspaceIncludesProjectB: workspaceIds.includes("project-b"),
      workspaceIncludesOtherWallet: workspaceIds.includes("other-wallet"),
      workspaceIncludesOutsideWindow: workspaceIds.includes("outside-window"),
      projectIds: project.data.map((entry) => entry.id),
    }).toEqual({
      workspaceIncludesProjectA: true,
      workspaceIncludesProjectB: false,
      workspaceIncludesOtherWallet: false,
      workspaceIncludesOutsideWindow: false,
      projectIds: ["project-a"],
    });
  });

  it("answers invalid windows, filters and cursors in the public error shape", async () => {
    const { handler, now } = makeApp({ publicRows: true });
    const invalid = await handler(new Request("http://localhost/api/sonnely/v1/usage?start_ms=" + now + "&end_ms=" + now, { headers: bearer(usageToken) }));
    const invalidBody = await invalid.json() as { error: { message: string; type: string; param: null; code: null } };
    const malformed = await handler(new Request("http://localhost/api/sonnely/v1/usage?start_ms=not-a-number", { headers: bearer(usageToken) }));
    const malformedBody = await malformed.json() as { error: { message: string } };
    const cursor = await handler(new Request("http://localhost/api/sonnely/v1/usage?cursor=not-a-cursor", { headers: bearer(usageToken) }));
    expect({
      invalidStatus: invalid.status,
      invalidError: invalidBody.error,
      malformedStatus: malformed.status,
      malformedMessage: malformedBody.error.message,
      cursorStatus: cursor.status,
    }).toEqual({
      invalidStatus: 400,
      invalidError: { message: "start_ms must be before end_ms.", type: "invalid_request_error", param: null, code: null },
      malformedStatus: 400,
      malformedMessage: "Window and limit values must be nonnegative integers.",
      cursorStatus: 400,
    });
  });

  it("exports every visible settled row beyond row 100", async () => {
    const now = Date.now();
    const bulk = bulkRows(101, now);
    const { handler } = makeApp({
      rows: [
        ...bulk,
        { ...row("team-project", walletB, "Complete", now - 1000), project: "project-a" },
        { ...row("other-project", walletB, "Complete", now - 1000), project: "project-b" },
        row("other-workspace", walletB, "Complete", now - 1000),
        row("unreported", walletA, "Unreported", now - 1000),
        row("failed-bulk", walletA, "Failed", now - 1000),
      ],
      teams: [{
        id: "team-a",
        name: "Team A",
        members: [
          { wallet: walletB, role: "Owner" },
          { wallet: walletA, role: "Member" },
        ],
        invites: [],
        projects: [{ id: "project-a", name: "Project A", budget: 10_000, spent: 0, archived: false }],
      }],
    });
    const response = await handler(new Request("http://localhost/api/sonnely/usage-max?days=30", { headers: { cookie: "sonnely_session=" + tokenA } }));
    const body = await response.json() as { rows: { id: string }[] };
    const ids = body.rows.map((r) => r.id);
    expect({
      status: response.status,
      count: ids.length,
      row101: ids.includes("bulk-100"),
      teamProject: ids.includes("team-project"),
      hiddenOrUnsettled: ["other-project", "other-workspace", "unreported", "failed-bulk"].some((id) => ids.includes(id)),
    }).toEqual({
      status: 200,
      count: 102,
      row101: true,
      teamProject: true,
      hiddenOrUnsettled: false,
    });
  });
});
