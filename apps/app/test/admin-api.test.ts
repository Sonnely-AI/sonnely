import { apiErrorMediaType } from "../src/api-error-format.ts";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ConfigProvider, Layer, Scheduler } from "effect";
import { HttpRouter, HttpServer } from "effect/http";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as Admin from "../gen/app__admin.effect.vibe";
import * as Crm from "../gen/app__admin__crm.effect.vibe";
import * as Referrals from "../gen/app__admin__referrals.effect.vibe";
import type * as Deposits from "../gen/app__billing__deposits.ts";
import * as Ledger from "../gen/app__billing__ledger.effect.vibe";
import * as Session from "../gen/app__session.effect.vibe";
import type * as Usage from "../gen/app__usage.ts";
import * as WorkspaceKeys from "../gen/app__keys.effect.vibe";
import { adminApi } from "../src/api/admin.vibe";
import { sessionDigest } from "../src/api/session/signin.ts";
import { store } from "../src/serve.vibe";

const operator = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";
const account = "DjVE6JNiYq52M37YLBjLvDSMaVG9eRQFRkPRCPwdJnn";
const token = "admin-api-test-session";
const cleanups: Array<() => void | Promise<void>> = [];

function stateLayer(dir: string) {
  return Layer.provideMerge(
    Layer.mergeAll(
      Admin.stored("admin"),
      Crm.stored("admin-crm"),
      Referrals.stored("admin-referrals"),
      Ledger.stored("billing-ledger"),
      Session.stored("session"),
      WorkspaceKeys.stored("workspace-keys"),
    ),
    store(dir),
  );
}

function writeSession(dir: string) {
  writeFileSync(join(dir, "session"), JSON.stringify({
    challenges: [],
    logins: [{
      digest: sessionDigest(token),
      nonce: "nonce",
      wallet: operator,
      createdAt: 1,
      expiresAt: Date.now() + 60_000,
      state: "LoginActive",
    }],
  }));
}

function makeAdminApi(env = process.env) {
  const dir = mkdtempSync(join(process.cwd(), ".tmp-admin-api-"));
  cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
  writeSession(dir);
  const scheduler = Layer.succeed(Scheduler.Scheduler, new Scheduler.MixedScheduler("sync"));
  const appLayer = Layer.provideMerge(adminApi, stateLayer(dir)).pipe(
    Layer.provide(HttpServer.layerServices),
    Layer.provideMerge(ConfigProvider.layer(ConfigProvider.fromEnvRecord(env))),
    Layer.provideMerge(scheduler),
  );
  const app = HttpRouter.toWebHandler(appLayer);
  cleanups.push(() => app.dispose());
  return { handler: app.handler, dir };
}

function post(handler: (request: Request) => Promise<Response>, path: string, body: unknown, cookie = true) {
  return handler(new Request("http://localhost" + path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(cookie ? { cookie: "sonnely_session=" + token } : {}),
    },
    body: JSON.stringify(body),
  }));
}

async function grantOperator(handler: (request: Request) => Promise<Response>) {
  const response = await post(handler, "/api/machines/admin", { type: "grant", wallet: operator, role: "Admin", at: 1 });
  if (!response.ok) throw new Error("operator grant failed: " + response.status);
}

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

describe("admin API", () => {
  // spec/app/admin/index.md, "Story: Read provider credit balances"
  it("reads provider balances only for administrators and distinguishes actual zero from inaccessible balances", async () => {
    const nureta = "https://developer.nureta.ai/api/v3/account";
    const venice = "https://api.venice.ai/api/v1/billing/balance";
    const calls: { url: string; method: string; authorization: string | null }[] = [];
    let refreshed = false;
    vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init);
      calls.push({ url: request.url, method: request.method, authorization: request.headers.get("authorization") });
      if (request.url === nureta) {
        return Promise.resolve(Response.json({ balance_usd: refreshed ? 0 : 30.056, token: "test-nureta-credit-key" }));
      }
      if (request.url === venice) {
        return Promise.resolve(refreshed
          ? Response.json({ balances: { usd: null, diem: 2.5, bundledCredits: null, earnedCredits: 4 } })
          : Response.json({ error: "test-venice-credit-key" }, { status: 401 }));
      }
      return Promise.resolve(new Response(null, { status: 404 }));
    });
    cleanups.push(() => { vi.unstubAllGlobals(); });
    const { handler } = makeAdminApi({
      NEAR_AI_API_KEY: "test-near-credit-key",
      PHALA_AI_API_KEY: "test-phala-credit-key",
      SONNELY_NURETA_API_KEY: "test-nureta-credit-key",
      SONNELY_VENICE_API_KEY: "test-venice-credit-key",
    });
    const path = "http://localhost/api/admin/provider-credits";
    const authorized = () => handler(new Request(path, { headers: { cookie: "sonnely_session=" + token } }));
    const unsigned = await handler(new Request(path, { headers: { accept: apiErrorMediaType } }));
    const legacy = await handler(new Request(path));
    expect(await legacy.json()).toEqual({ error: "sign in required" });
    const signedIn = await authorized();
    expect(await unsigned.json()).toEqual({
      error: { message: "sign in required", type: "invalid_request_error", param: null, code: null },
    });
    expect([unsigned.status, signedIn.status, calls.length]).toEqual([401, 403, 0]);

    await grantOperator(handler);
    const response = await authorized();
    const first: unknown = await response.json();
    refreshed = true;
    const second = await authorized();
    const snapshot: unknown = await second.json();
    const staticProviders = [
      { name: "NEAR AI", credit: { tag: "ProviderUnsupported" } },
      { name: "Phala", credit: { tag: "ProviderUnsupported" } },
      { name: "Tinfoil", credit: { tag: "ProviderUnconfigured" } },
    ];
    expect({
      statuses: [response.status, second.status],
      cache: [response.headers.get("cache-control"), second.headers.get("cache-control")],
      first,
      snapshot,
      network: calls.sort((left, right) => left.url.localeCompare(right.url)),
    }).toEqual({
      statuses: [200, 200],
      cache: ["no-store", "no-store"],
      first: { providers: [
        ...staticProviders,
        { name: "Nureta", credit: { tag: "ProviderAvailable", amounts: [{ unit: "USD", micros: 30_056_000 }] } },
        { name: "Venice", credit: { tag: "ProviderUnavailable" } },
      ] },
      snapshot: { providers: [
        ...staticProviders,
        { name: "Nureta", credit: { tag: "ProviderAvailable", amounts: [{ unit: "USD", micros: 0 }] } },
        { name: "Venice", credit: { tag: "ProviderAvailable", amounts: [
          { unit: "DIEM", micros: 2_500_000 }, { unit: "Earned credits", micros: 4_000_000 },
        ] } },
      ] },
      network: [
        { url: venice, method: "GET", authorization: "Bearer test-venice-credit-key" },
        { url: venice, method: "GET", authorization: "Bearer test-venice-credit-key" },
        { url: nureta, method: "GET", authorization: "Bearer test-nureta-credit-key" },
        { url: nureta, method: "GET", authorization: "Bearer test-nureta-credit-key" },
      ],
    });
  });
  // spec/app/admin/operators.md, "Only an operator can grant access"
  it("bootstraps the role-specific operator wallets from the deployment environment", async () => {
    const support = "4vMsoUT2BWatFweudnQM1xedRLKEJgM8v4z2o2o9c2d";
    const finance = "7vMsoUT2BWatFweudnQM1xedRLKEJgM8v4z2o2o9c2e";
    const secondAdmin = "8vMsoUT2BWatFweudnQM1xedRLKEJgM8v4z2o2o9c2f";
    const saved = {
      SONNELY_ADMIN_WALLETS: process.env.SONNELY_ADMIN_WALLETS,
      SONNELY_SUPPORT_WALLETS: process.env.SONNELY_SUPPORT_WALLETS,
      SONNELY_FINANCE_WALLETS: process.env.SONNELY_FINANCE_WALLETS,
    };
    process.env.SONNELY_ADMIN_WALLETS = [operator, account, secondAdmin, operator].join(", ");
    process.env.SONNELY_SUPPORT_WALLETS = support;
    process.env.SONNELY_FINANCE_WALLETS = finance;
    try {
      const { handler } = makeAdminApi();
      const response = await handler(new Request("http://localhost/api/machines/admin", { headers: { cookie: "sonnely_session=" + token } }));
      const body = await response.json() as Admin.Registry;
      expect({ status: response.status, roster: body.ops.roster }).toEqual({
        status: 200,
        roster: [
          { wallet: operator, role: "Admin" },
          { wallet: account, role: "Admin" },
          { wallet: secondAdmin, role: "Admin" },
          { wallet: support, role: "Support" },
          { wallet: finance, role: "Finance" },
        ],
      });
    } finally {
      for (const [key, value] of Object.entries(saved)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });

  // spec/app/admin/operators.md, "Only an operator can grant access"
  it("requires the bootstrap operator to be an administrator", async () => {
    const { handler } = makeAdminApi();
    const narrow = await post(handler, "/api/machines/admin", { type: "grant", wallet: operator, role: "Support", at: 1 });
    const empty = await handler(new Request("http://localhost/api/machines/admin", { headers: { cookie: "sonnely_session=" + token } }));
    await grantOperator(handler);
    const granted = await handler(new Request("http://localhost/api/machines/admin", { headers: { cookie: "sonnely_session=" + token } }));
    expect({
      narrowStatus: narrow.status,
      emptyResponse: (await empty.json()) as { error: string },
      roster: (await granted.json() as Admin.Registry).ops.roster,
    }).toEqual({
      narrowStatus: 409,
      emptyResponse: { error: "administrator access required" },
      roster: [{ wallet: operator, role: "Admin" }],
    });
  });

  // spec/app/admin/operators.md, "The last administrator cannot lose access"
  it("keeps an administrator while support or finance operators remain", async () => {
    const { handler, dir } = makeAdminApi();
    const support = account;
    const secondAdmin = "8vMsoUT2BWatFweudnQM1xedRLKEJgM8v4z2o2o9c2f";
    await grantOperator(handler);
    const addSupport = await post(handler, "/api/machines/admin", { type: "grant", wallet: support, role: "Support", at: 2 });
    const demoteLast = await post(handler, "/api/machines/admin", { type: "grant", wallet: operator, role: "Support", at: 3 });
    const revokeLast = await post(handler, "/api/machines/admin", { type: "revoke", wallet: operator, at: 4 });
    const addSecond = await post(handler, "/api/machines/admin", { type: "grant", wallet: secondAdmin, role: "Admin", at: 5 });
    const demoteFirst = await post(handler, "/api/machines/admin", { type: "grant", wallet: operator, role: "Support", at: 6 });
    const registry = JSON.parse(readFileSync(join(dir, "admin"), "utf8")) as Admin.Registry;
    expect({
      statuses: [addSupport.status, demoteLast.status, revokeLast.status, addSecond.status, demoteFirst.status],
      roster: registry.ops.roster,
    }).toEqual({
      statuses: [200, 409, 409, 200, 200],
      roster: [
        { wallet: operator, role: "Support" },
        { wallet: support, role: "Support" },
        { wallet: secondAdmin, role: "Admin" },
      ],
    });
  });

  // spec/app/admin/index.md, "What the admin reads elsewhere"
  it("joins the keys and billing states the machines persist", async () => {
    const { handler, dir } = makeAdminApi();
    writeFileSync(join(dir, "workspace-keys"), JSON.stringify({ keys: [], refundRefs: [] }));
    writeFileSync(join(dir, "billing-ledger"), JSON.stringify({ balance: 0, entries: [] }));
    await grantOperator(handler);
    const response = await handler(new Request("http://localhost/api/admin/overview", { headers: { cookie: "sonnely_session=" + token } }));
    const body = await response.json() as Record<string, unknown>;
    expect({ status: response.status, keys: body.keys, billing: body.billing }).toEqual({
      status: 200,
      keys: { keys: [], refundRefs: [] },
      billing: { balance: 0, entries: [] },
    });
  });

  // spec/app/admin/crm.md, "Story: Measure workspace activation"
  it("measures activation only for wallets in the new workspace cohort", async () => {
    const { handler, dir } = makeAdminApi();
    const now = Date.now();
    const day = 86_400_000;
    const free = "4vMsoUT2BWatFweudnQM1xedRLKEJgM8v4z2o2o9c2d";
    const alreadyPaid = "7vMsoUT2BWatFweudnQM1xedRLKEJgM8v4z2o2o9c2e";
    const old = "8vMsoUT2BWatFweudnQM1xedRLKEJgM8v4z2o2o9c2f";
    const profile = (wallet: string, joined: number, onboarding: string, accepted: boolean): Crm.CustomerProfile => ({
      wallet, name: "", username: "", joined, onboarding, termsVersion: accepted ? "v1" : "",
      termsAcceptedAt: accepted ? joined : 0, inviter: "", updatedAt: now,
    });
    const request = (id: string, wallet: string, time: number, cost: number, status: Usage.Status = "Complete"): Usage.Row => ({
      id, wallet, time, cost, status, provider: "NearAI", keyName: "Console", keyId: "", project: "",
      model: "test", input: status === "Pending" ? 0 : 1, output: status === "Pending" ? 0 : 1, cached: -1, providerMs: -1,
    });
    const intent = (reference: string, wallet: string, createdAt: number, status: Deposits.DepositStatus): Deposits.Intent => ({
      reference, wallet, asset: "USDC", amount: 100, atomic: 100, createdAt, expiresAt: createdAt + day, status,
    });
    writeFileSync(join(dir, "admin-crm"), JSON.stringify({
      ...Crm.initial, profiles: [
        profile(account, now - 4 * day, "fund", true),
        profile(free, now - 3 * day, "later", true),
        profile(alreadyPaid, now - 2 * day, "pending", false),
        profile(old, now - 20 * day, "fund", true),
      ],
    }));
    writeFileSync(join(dir, "billing-deposits"), JSON.stringify({
      intents: [
        intent("funded", account, now - 3 * day, { tag: "Finalized", signature: "confirmed" }),
        intent("open", free, now - day, { tag: "Pending" }),
        intent("old", alreadyPaid, now - 5 * day, { tag: "Finalized", signature: "paid-before-joining" }),
      ],
    }));
    writeFileSync(join(dir, "usage"), JSON.stringify({
      rows: [
        request("first", account, now - 2 * day, 12),
        request("repeat", account, now - day, 13),
        request("free", free, now - day, 0),
        request("unsettled", free, now - day, 30, "Pending"),
        request("before-join", alreadyPaid, now - 6 * day, 2),
        request("after-join", alreadyPaid, now - day, 3),
        request("old-wallet", old, now - day, 15),
      ],
    }));
    await grantOperator(handler);
    const response = await handler(new Request("http://localhost/api/admin/overview", { headers: { cookie: "sonnely_session=" + token } }));
    const body = await response.json() as { activation: unknown };
    expect({ status: response.status, activation: body.activation }).toEqual({
      status: 200,
      activation: { joined: 3, accepted: 2, finishedSetup: 2, startedFunding: 2, funded: 1, firstPaid: 1 },
    });
  });

  // spec/app/keys.md, "Only an active key can be revoked"
  it("lets an administrator revoke the selected customer's key once", async () => {
    const { handler, dir } = makeAdminApi();
    const path = "/api/admin/revoke-key";
    const denied = await post(handler, path, { account, id: "customer-key" }, false);
    await grantOperator(handler);
    await post(handler, "/api/machines/admin", { type: "register", id: account, subject: "User", at: Date.now() });
    const customerKey = {
      id: "customer-key", label: "Customer", prefix: "sonnely_live_customer", hash: "customer-hash", wallet: account,
      project: "", scopes: ["inference"], cap: 0, dailyCap: 0, expiresAt: 0, status: "Active",
      createdAt: 1, lastUsedAt: 0, spent: 0, dayKey: "", daySpent: 0,
    };
    const operatorKey = { ...customerKey, id: "operator-key", prefix: "sonnely_live_operator", hash: "operator-hash", wallet: operator };
    writeFileSync(join(dir, "workspace-keys"), JSON.stringify({ keys: [customerKey, operatorKey], refundRefs: [] }));
    const payload = { account, id: customerKey.id };
    const wrongOwner = await post(handler, path, { ...payload, id: operatorKey.id });
    const revoked = await post(handler, path, payload);
    const retried = await post(handler, path, payload);
    const overview = await handler(new Request("http://localhost/api/admin/overview", { headers: { cookie: "sonnely_session=" + token } }));
    const result = await overview.json() as { keys: WorkspaceKeys.Keys; registry: Admin.Registry };
    expect({
      statuses: [denied.status, wrongOwner.status, revoked.status, retried.status],
      keys: result.keys.keys.map(({ id, status }) => ({ id, status })),
      audit: result.registry.audit.filter(({ act }) => act === "account.revoke-key").map(({ actor, target }) => ({ actor, target })),
    }).toEqual({
      statuses: [403, 404, 200, 200],
      keys: [{ id: customerKey.id, status: "Revoked" }, { id: operatorKey.id, status: "Active" }],
      audit: [{ actor: operator, target: account }],
    });
  });

  // spec/app/billing/ledger.md, "Story: Adjust a balance"
  // spec/app/admin/crm.md, "A balance adjustment is recorded without overdrawing the balance read"
  it("treats a repeated adjustment request as the same audited write", async () => {
    const { handler, dir } = makeAdminApi();
    await grantOperator(handler);
    const adjustment = {
      id: "adjustment-repeat",
      activityId: "activity-repeat",
      account,
      delta: 5_000,
      reason: "goodwill credit for the outage",
    };
    const direct = await post(handler, "/api/machines/admin-crm", {
      ...adjustment, type: "recordAdjustment", admin: operator, balanceBefore: 0, summary: adjustment.reason, now: 1,
    });
    const first = await post(handler, "/api/admin/adjust", adjustment);
    const second = await post(handler, "/api/admin/adjust", adjustment);
    const distinct = await post(handler, "/api/admin/adjust", { ...adjustment, id: "adjustment-repeat-2", activityId: "activity-repeat-2" });
    const crmResponse = await handler(new Request("http://localhost/api/machines/admin-crm", { headers: { cookie: "sonnely_session=" + token } }));
    const ledger = (existsSync(join(dir, "billing-ledger")) ? JSON.parse(readFileSync(join(dir, "billing-ledger"), "utf8")) : Ledger.initial) as Ledger.Ledger;
    const crm = await crmResponse.json() as Crm.Crm;
    expect({
      statuses: [direct.status, first.status, second.status, distinct.status],
      replies: [await first.json(), await second.json()],
      ledgerAdjustments: ledger.entries.filter((entry) => entry.detail.startsWith("adjustment-repeat")),
      crmAdjustments: crm.adjustments.filter((row) => row.id.startsWith("adjustment-repeat")),
      crmActivities: crm.activities.filter((row) => row.kind === "adjust"),
    }).toEqual({
      statuses: [403, 200, 200, 200],
      replies: [{ ok: true, balanceAfter: 5_000 }, { ok: true, balanceAfter: 5_000 }],
      ledgerAdjustments: [
        { wallet: account, kind: "AdjustCredit", detail: adjustment.id, amount: 5_000 },
        { wallet: account, kind: "AdjustCredit", detail: "adjustment-repeat-2", amount: 5_000 },
      ],
      crmAdjustments: [
        expect.objectContaining({ id: adjustment.id, account, admin: operator, delta: 5_000 }),
        expect.objectContaining({ id: "adjustment-repeat-2", account, admin: operator, delta: 5_000 }),
      ],
      crmActivities: [
        expect.objectContaining({ account, kind: "adjust" }),
        expect.objectContaining({ account, kind: "adjust" }),
      ],
    });
  });

  // spec/app/billing/ledger.md, "An adjustment credits or debits once per record"
  it("does not move credit when the audited record cannot be written", async () => {
    const { handler, dir } = makeAdminApi();
    await grantOperator(handler);
    const collision = "adjustment-conflict";
    const note = await post(handler, "/api/machines/admin-crm", {
      type: "addNote",
      id: collision,
      account,
      actor: operator,
      note: "existing customer timeline row",
      now: 1,
    });
    const adjusted = await post(handler, "/api/admin/adjust", {
      id: collision,
      activityId: collision,
      account,
      delta: 5_000,
      reason: "goodwill credit for the outage",
    });
    const ledger = (existsSync(join(dir, "billing-ledger")) ? JSON.parse(readFileSync(join(dir, "billing-ledger"), "utf8")) : Ledger.initial) as Ledger.Ledger;
    expect({ noteStatus: note.status, adjustStatus: adjusted.status, entries: ledger.entries }).toEqual({
      noteStatus: 200,
      adjustStatus: 409,
      entries: [],
    });
  });
});
