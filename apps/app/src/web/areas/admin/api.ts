import { z } from "zod";
import { parseSession } from "../../../session-view.vibe";
import { browserJson } from "../../browser-transport.vibe";
import * as Admin from "../../../../gen/app__admin.ts";
import * as Crm from "../../../../gen/app__admin__crm.ts";
import * as Deposits from "../../../../gen/app__billing__deposits.ts";
import * as Ledger from "../../../../gen/app__billing__ledger.ts";
import * as Keys from "../../../../gen/app__keys.ts";
import * as Referrals from "../../../../gen/app__admin__referrals.ts";
import * as Operations from "../../../../gen/app__billing.ts";
import * as Payouts from "../../../../gen/app__billing__payouts.ts";
import type * as Support from "../../../../gen/app__support.ts";
import * as Usage from "../../../../gen/app__usage.ts";
import type { AdminOverviewData } from "./overview.tsx";
import type { ProviderId } from "../console/playground-data.ts";
import { parseSupportState } from "../../../support-model.ts";

const pageSize = 25;
const OverviewPayload = z.object({
  registry: z.unknown(), crm: z.unknown(), usage: z.unknown(), support: z.unknown(),
  keys: z.unknown(), billing: z.unknown(), deposits: z.unknown(), referrals: z.unknown(), payouts: z.unknown(), reconciliation: z.unknown(),
});
const MachineReply = z.object({ ok: z.boolean().optional(), error: z.string().optional(), state: z.unknown().optional() }).passthrough();
const ProviderCosts = z.object({
  reconciled: z.number(), customerMicros: z.number(), providerNano: z.number(),
  pending: z.number(), canReconcile: z.boolean(),
  rows: z.array(z.object({
    reference: z.string(), inferenceId: z.string(), wallet: z.string(), model: z.string(), time: z.number(),
    customerMicros: z.number(), providerNano: z.number().nullable(), status: z.enum(["pending", "reconciled"]),
  })),
});
export type ProviderCosts = z.infer<typeof ProviderCosts>;
const HeldCreditQueue = z.object({
  held: z.array(z.object({
    id: z.string(), wallet: z.string(), model: z.string().optional(), created: z.number(),
    cost: z.number(), status: z.enum(["pending", "unreported"]), providerRequest: z.string().optional(),
    kind: z.enum(["usage", "video"]), videoRef: z.string().optional(),
  })),
  recent: z.array(z.object({
    id: z.string(), usage: z.string(), admin: z.string(), created: z.number(),
    resolution: z.enum(["release", "settle"]), evidence: z.string(), held: z.number(), charged: z.number(),
  })),
});

export type HeldCreditQueue = z.infer<typeof HeldCreditQueue>;

type AdminStates = Awaited<ReturnType<typeof readMachines>>;
type CustomerRow = ReturnType<typeof customersFrom>[number];
type TicketRow = ReturnType<typeof ticketRow>;
export type Customer = CustomerRow;
export type CustomerDetail = NonNullable<ReturnType<typeof customerDetail>>;
export type Ticket = TicketRow;
export type Thread = NonNullable<ReturnType<typeof thread>>;
export type Trace = ReturnType<typeof traceRow>;
export type Task = ReturnType<typeof taskRow>;
export type OperatorOption = { id: string; wallet: string; name: string };

function crmOf(states: AdminStates) {
  return states["admin-crm"] ?? Crm.initial;
}

function operatorWallet(states: AdminStates) {
  return states.session?.tag === "SignedIn" ? states.session.wallet : states.admin?.ops.roster[0]?.wallet ?? "";
}

async function readSession() {
  const response = await browserJson("/api/session");
  return response.ok ? parseSession(response.value) : undefined;
}

async function actingOperator() {
  const session = await readSession();
  return session?.tag === "SignedIn" ? session.wallet : "";
}

function taskRow(task: Crm.FollowUp, customers: CustomerRow[]) {
  const customer = customers.find((row) => row.id === task.account);
  return { ...task, dueAt: task.dueAt || undefined, doneAt: task.doneAt || undefined, wallet: task.account, name: customer?.name ?? "" };
}

function customerBalance(states: AdminStates, wallet: string) {
  return Ledger.balanceOf(states["billing-ledger"] ?? Ledger.initial, wallet);
}

// spec/app/admin/index.md, "What the admin reads elsewhere"
async function readMachines() {
  const session = await readSession();
  const response = await browserJson("/api/admin/overview");
  const payload = response.ok ? OverviewPayload.safeParse(response.value) : undefined;
  const joined = payload?.success ? payload.data : undefined;
  return {
    session,
    admin: Admin.parseState(joined?.registry),
    "admin-crm": Crm.parseState(joined?.crm),
    usage: Usage.parseState(joined?.usage),
    support: parseSupportState(joined?.support),
    "workspace-keys": Keys.parseState(joined?.keys),
    "billing-ledger": Ledger.parseState(joined?.billing),
    "billing-deposits": Deposits.parseState(joined?.deposits),
    "admin-referrals": Referrals.parseState(joined?.referrals),
    "billing-payouts": Payouts.parseState(joined?.payouts),
    "billing-provider-reconciliation": Operations.parseState(joined?.reconciliation),
  };
}

async function postAdminRequest(path: string, event: unknown, fallback: string) {
  const response = await browserJson(path, { method: "POST", value: event });
  const payload = MachineReply.safeParse(response.value);
  if (!response.ok || !payload.success || payload.data.ok === false) {
    throw new Error(payload.success ? payload.data.error ?? fallback : fallback);
  }
  return payload.data;
}

type MachineEvents = { admin: Admin.Event; "admin-crm": Crm.Event; support: Support.Event };

async function postMachine<Name extends keyof MachineEvents>(name: Name, event: MachineEvents[Name]): Promise<void> {
  await postAdminRequest("/api/machines/" + name, event, "The machine refused the event.");
}

function cursorPage<Row extends { id: string }>(rows: Row[], cursor?: string) {
  const start = cursor ? Math.max(0, rows.findIndex((row) => row.id === cursor) + 1) : 0;
  const page = rows.slice(start, start + pageSize);
  return { page, isDone: start + pageSize >= rows.length, continueCursor: page.at(-1)?.id ?? "" };
}

const ticketStates = { Open: "open", InProgress: "in_progress", Resolved: "resolved" } as const;
const lowerTicketState = (state: Support.TicketState) => ticketStates[state];
const upperTicketState = (state: string) => (state === "in_progress" ? "InProgress" : state === "resolved" ? "Resolved" : "Open");
const lowerStatus = (status: string) => status.toLowerCase();
const providerIdByUsage: Record<Usage.Row["provider"], ProviderId> = { NearAI: "near-ai", Phala: "phala", Tinfoil: "tinfoil" };

function ticketRow(ticket: Support.Ticket, account?: string) {
  return {
    id: ticket.id,
    account: account ?? ticket.wallet ?? "",
    email: ticket.email,
    topic: ticket.topic,
    message: ticket.message,
    state: lowerTicketState(ticket.state),
    opened: ticket.openedAt,
    updated: ticket.updatedAt,
    replyCount: ticket.replies.length,
    assignedWallet: ticket.assignedTo || undefined,
  };
}

function supportRows(support: Support.Tickets | undefined) {
  return (support?.tickets ?? []).map(ticket => ticketRow(ticket));
}

function thread(ticket: Support.Ticket | undefined, customers: CustomerRow[]) {
  if (!ticket) return null;
  const row = ticketRow(ticket);
  const customer = customers.find((item) => item.id === row.account) ?? { id: row.account, wallet: "", name: "", username: "" };
  return {
    ...row,
    customer,
    replies: ticket.replies.map((reply, index: number) => ({
      id: ticket.id + "-reply-" + index,
      author: reply.author === "Staff" ? reply.authorWallet || "Unavailable" : reply.author,
      visibility: reply.visibility.toLowerCase(),
      body: reply.body,
      time: reply.time,
    })),
  };
}

function traceProvider(state: Operations.ProviderReconciliation | undefined, reference: string) {
  const binding = state?.bindings.find((row) => row.reference === reference);
  if (!binding) return { providerRequest: undefined, providerNano: undefined };
  const cost = state?.costs.find((row) => row.inferenceId === binding.inferenceId);
  return { providerRequest: binding.inferenceId, providerNano: cost?.nanoUsd };
}

function traceRow(row: Usage.Row, account: string, operations?: Operations.ProviderReconciliation) {
  return {
    id: row.id,
    account,
    wallet: account,
    started: row.time,
    settled: row.status === "Pending" ? undefined : row.time + Math.max(0, row.providerMs),
    keyName: row.keyName,
    model: row.model,
    provider: providerIdByUsage[row.provider],
    status: lowerStatus(row.status),
    input: row.input,
    output: row.output,
    cached: row.cached,
    cost: row.cost,
    providerMs: row.providerMs < 0 ? undefined : row.providerMs,
    providerRequest: traceProvider(operations, row.id).providerRequest,
    providerNano: traceProvider(operations, row.id).providerNano,
    outcome: row.status === "Complete" ? "complete" : undefined,
  };
}

function customersFrom(states: AdminStates) {
  const admin = states.admin;
  const crm = crmOf(states);
  const records = [...(admin?.records ?? [])];
  for (const profile of crm.profiles) {
    if (!records.some((row) => row.id === profile.wallet)) records.push({ id: profile.wallet, subject: "User", status: "Active", usage: 0 });
  }
  return records.map(record => {
    const profile = crm.profiles.find((row) => row.wallet === record.id);
    const usageRows = (states.usage?.rows ?? []).filter(row => row.wallet === record.id);
    const balance = customerBalance(states, record.id);
    const flags = new Set(crm.flags.filter((row) => row.account === record.id).map((row) => row.flag));
    if (record.status === "Suspended") flags.add("suspended");
    if (balance > 0) flags.add("funded");
    return {
      id: record.id,
      wallet: record.id,
      name: profile?.name ?? "",
      username: profile?.username ?? "",
      joined: profile?.joined ?? 0,
      balance,
      role: record.subject === "Org" ? "organization" : "owner",
      funded: balance > 0,
      active: usageRows.some(row => row.status === "Complete"),
      flags: [...flags],
      usage: record.usage,
      status: record.status,
    };
  });
}

function customerDetail(id: string, states: AdminStates) {
  const customers = customersFrom(states);
  const customer = customers.find((row) => row.id === id);
  if (!customer) return null;
  const crm = crmOf(states);
  const profile = crm.profiles.find((row) => row.wallet === id);
  const usage = (states.usage?.rows ?? []).filter(row => row.wallet === id);
  const traces = usage.map(row => traceRow(row, id, states["billing-provider-reconciliation"]));
  const tickets = supportRows(states.support).filter(row => row.account === id);
  const keys = (states["workspace-keys"]?.keys ?? []).filter(key => key.wallet === id).map(key => ({
    id: key.id,
    name: key.label,
    prefix: key.prefix,
    lastUsed: key.lastUsedAt || undefined,
    revoked: key.status === "Revoked",
  }));
  const deposits = (states["billing-deposits"]?.intents ?? []).filter(item => item.wallet === id).map(item => ({
    id: item.reference,
    reference: item.reference,
    time: item.createdAt,
    cluster: "mainnet",
    amount: item.amount,
    signature: item.status?.tag === "Finalized" ? item.status.signature : undefined,
  }));
  const activity = crm.activities.filter((row) => row.account === id).sort((a, b) => b.time - a.time);
  const tasks = crm.tasks.filter((task) => task.account === id).map((task) => taskRow(task, customers));
  const audit = (states.admin?.audit ?? []).filter(entry => entry.target === id);
  const inviterRow = profile?.inviter ? customers.find((row) => row.id === profile.inviter) : undefined;
  const inviter = profile?.inviter ? inviterRow ?? { id: profile.inviter, wallet: profile.inviter, name: "", username: undefined, joined: 0, balance: 0, role: "owner", funded: false, active: false, flags: [] } : undefined;
  const referralState = states["admin-referrals"];
  const ownedCodes = new Set((referralState?.codes ?? []).filter((row) => row.owner === id).map((row) => row.code));
  const referred = (referralState?.signups ?? []).filter((row) => ownedCodes.has(row.code));
  return {
    customer: { ...customer, onboarding: profile?.onboarding || undefined },
    suspended: customer.status === "Suspended",
    flags: customer.flags,
    active: customer.active,
    funded: customer.funded,
    acceptedTerms: profile?.termsVersion || undefined,
    acceptedAt: profile?.termsAcceptedAt || undefined,
    inviter,
    stats: {
      totalSpend: Usage.completeCost(usage),
      totalDeposits: deposits.reduce((sum: number, row) => sum + row.amount, 0),
      requestCount: traces.length,
      lastActiveAt: traces.at(-1)?.started,
      referredCount: referred.length,
    },
    keys,
    deposits,
    adjustments: crm.adjustments.filter((row) => row.account === id).map((row) => ({ ...row, adminWallet: row.admin })).sort((a, b) => b.time - a.time),
    tickets,
    traces,
    referrals: referred.map((row) => ({ wallet: row.wallet, code: row.code, stage: row.stage.toLowerCase() })),
    tasks,
    activity,
    timeline: [
      ...audit.map(entry => ({ id: "audit-" + entry.at + entry.act, kind: entry.act, summary: entry.summary, actor: entry.actor, time: entry.at })),
      ...activity.map(row => ({ ...row, summary: row.note })),
    ].sort((a, b) => b.time - a.time),
  };
}

function overview(states: AdminStates) {
  const now = Date.now();
  const day = 86_400_000;
  const usage30 = (states.usage?.rows ?? []).filter((row) => row.time >= now - 30 * day);
  const { requests, complete, failed, input, output, spend } = Usage.totals(usage30);
  const deposits30 = (states["billing-deposits"]?.intents ?? []).filter((row) => row.status?.tag === "Finalized" && row.createdAt >= now - 30 * day);
  const models = Object.fromEntries([...Map.groupBy(usage30, row => row.model)].map(([model, rows]) => {
    const counts = Usage.totals(rows);
    return [model, {
      requests: counts.requests,
      complete: counts.complete,
      failed: counts.failed,
      held: counts.requests - counts.complete - counts.failed,
      spendMicros: counts.spend,
    }];
  }));
  const profiles = crmOf(states).profiles;
  const recent14 = (time: number) => time >= now - 14 * day;
  const fundingStarted = new Set((states["billing-deposits"]?.intents ?? []).filter((row) => recent14(row.createdAt)).map((row) => row.wallet));
  const funded = new Set((states["billing-deposits"]?.intents ?? []).filter((row) => row.status?.tag === "Finalized" && recent14(row.createdAt)).map((row) => row.wallet));
  const active = new Set(usage30.filter((row) => row.status === "Complete").map((row) => row.wallet));
  const payoutRows = (states["billing-payouts"]?.payouts ?? []).map((row) => ({
    reference: row.reference,
    recipient: row.destination,
    treasury: Payouts.payoutWallet,
    cluster: "mainnet" as const,
    amount: row.amount,
    preparedAt: row.preparedAt,
    signature: Payouts.signatureOf(row.status) || undefined,
  })).sort((a, b) => b.preparedAt - a.preparedAt);
  return {
    stats: { requests, complete, failed, held: requests - complete - failed, input, output, spendMicros: spend },
    deposits: deposits30.length,
    depositMicros: deposits30.reduce((sum: number, row) => sum + row.amount, 0),
    activeWallets: active.size,
    tickets: (states.support?.tickets ?? []).filter((row) => row.state !== "Resolved").length,
    activation: {
      joined: profiles.filter((row) => recent14(row.joined)).length,
      accepted: profiles.filter((row) => row.termsAcceptedAt !== 0 && recent14(row.termsAcceptedAt)).length,
      finishedSetup: profiles.filter((row) => row.onboarding !== "" && row.onboarding !== "pending" && recent14(row.updatedAt)).length,
      startedFunding: fundingStarted.size,
      funded: funded.size,
      active: active.size,
      capped: false,
    },
    creditLiability: states["billing-ledger"]?.balance ?? 0,
    treasuryMicros: null,
    gateway: { state: "unavailable" as const },
    payouts: payoutRows,
    models,
    truncated: false,
  };
}

export async function readOverview(): Promise<AdminOverviewData> {
  const [states, costs, reviews] = await Promise.all([
    readMachines(),
    browserJson("/api/admin/provider-costs"),
    browserJson("/api/admin/held-credit"),
  ]);
  if (!costs.ok && costs.status !== 403) throw new Error("Provider cost reports are unavailable.");
  const finance = costs.ok ? ProviderCosts.parse(costs.value) : undefined;
  const creditRecovery = reviews.ok ? HeldCreditQueue.parse(reviews.value) : null;
  return { ...overview(states), finance, creditRecovery };
}

export async function readBadges() {
  const states = await readMachines();
  const openTickets = (states.support?.tickets ?? []).filter(row => row.state !== "Resolved").length;
  const now = Date.now();
  return { openTickets, overdueTasks: crmOf(states).tasks.filter((row) => row.doneAt === 0 && row.dueAt !== 0 && row.dueAt < now).length };
}

export async function readFollowUps() {
  const states = await readMachines();
  const operator = operatorWallet(states);
  const customers = customersFrom(states);
  return crmOf(states).tasks.filter((row) => row.doneAt === 0 && row.assignee === operator).map((row) => taskRow(row, customers));
}

export async function readSegments() {
  const states = await readMachines();
  const operator = operatorWallet(states);
  return crmOf(states).segments.filter((row) => row.admin === operator);
}

export async function readFlags() {
  return [...new Set(customersFrom(await readMachines()).flatMap((row) => row.flags))].sort();
}

const operatorRole = { Admin: "admin", Support: "support", Finance: "finance", Member: "member" } as const;

type OperatorRow = OperatorOption & {
  role: (typeof operatorRole)[keyof typeof operatorRole];
  lastActiveAt?: number;
  openTickets: number;
  openTasks: number;
};


export async function saveOperator({ wallet, role }: { wallet: string; role: "Admin" | "Support" | "Finance" }) {
  await postMachine("admin", { type: "grant", wallet: wallet.trim(), role, at: Date.now() });
}

export async function revokeOperator(wallet: string) {
  await postMachine("admin", { type: "revoke", wallet, at: Date.now() });
}

export async function readOperators(): Promise<OperatorRow[]> {
  const states = await readMachines();
  return (states.admin?.ops.roster ?? []).map(row => ({
    id: row.wallet,
    wallet: row.wallet,
    name: "",
    role: operatorRole[row.role],
    lastActiveAt: undefined,
    openTickets: (states.support?.tickets ?? []).filter((ticket) => ticket.assignedTo === row.wallet && ticket.state !== "Resolved").length,
    openTasks: crmOf(states).tasks.filter((task) => task.assignee === row.wallet && task.doneAt === 0).length,
  }));
}

export async function readCustomerFlags(id: string) {
  return customersFrom(await readMachines()).find((row) => row.id === id)?.flags ?? [];
}

export async function readCustomer(id: string) {
  return customerDetail(id, await readMachines());
}

export async function readSupportThread(id: string) {
  const states = await readMachines();
  return thread((states.support?.tickets ?? []).find(row => row.id === id), customersFrom(states));
}

export async function readAnalytics(days: number) {
  const states = await readMachines();
  const customers = customersFrom(states);
  const rows = states.usage?.rows ?? [];
  const now = Date.now();
  const rowsByDay = Map.groupBy(rows, row => new Date(row.time).toISOString().slice(0, 10));
  return {
    days: Array.from({ length: days }, (_, index) => {
      const day = new Date(now - (days - index - 1) * 86_400_000).toISOString().slice(0, 10);
      const { requests, complete: completed, spend } = Usage.totals(rowsByDay.get(day) ?? []);
      const deposits = (states["billing-deposits"]?.intents ?? []).filter((item) => new Date(item.createdAt).toISOString().slice(0, 10) === day);
      return {
        day,
        requests,
        completed,
        spend,
        signups: customers.filter((item) => new Date(item.joined).toISOString().slice(0, 10) === day).length,
        deposits: deposits.length,
        depositUsd: deposits.reduce((sum, item) => sum + item.amount, 0),
      };
    }),
    topModels: [...Map.groupBy(rows, row => row.model)].map(([model, group]) => ({
      model, requests: group.length, spend: Usage.completeCost(group),
    })).sort((a, b) => b.spend - a.spend).slice(0, 8),
    topCustomers: [...Map.groupBy(rows, row => row.wallet)].map(([id, group]) => {
      const customer = customers.find((item) => item.id === id);
      return { id, wallet: customer?.wallet ?? id, name: customer?.name ?? "", username: customer?.username ?? "", spend: Usage.completeCost(group), requests: group.length };
    }).filter((row) => row.id && row.spend > 0).sort((a, b) => b.spend - a.spend).slice(0, 8),
    providerSplit: [...Map.groupBy(rows, row => providerIdByUsage[row.provider])]
      .map(([provider, group]) => ({ provider, requests: group.length })).sort((a, b) => b.requests - a.requests),
    truncated: false,
  };
}

type AuditRow = {
  id: string; time: number; actor: string; action: string; targetKind: "account";
  targetId: string; summary: string; meta?: unknown;
};

export async function readAudit(query: string) {
  const states = await readMachines();
  const params = new URLSearchParams(query);
  const rows = (states.admin?.audit ?? []).map<AuditRow>(entry => ({ id: entry.at + entry.act + entry.target, time: entry.at, actor: entry.actor, action: entry.act, targetKind: "account", targetId: entry.target, summary: entry.summary, meta: undefined })).reverse();
  return cursorPage(rows.filter((row) => (!params.get("action") || row.action === params.get("action")) && (!params.get("actor") || row.actor.includes(String(params.get("actor")))) && row.time >= Number(params.get("since") ?? 0)), params.get("cursor") ?? undefined);
}

export async function readSupportInbox(query: string) {
  const states = await readMachines();
  const params = new URLSearchParams(query);
  const search = String(params.get("search") ?? "").toLowerCase();
  const filter = params.get("filter") ?? "all";
  const stateRank = { open: 0, in_progress: 1, resolved: 2 };
  const triage = (a: TicketRow, b: TicketRow) => {
    const state = (stateRank[a.state] ?? 0) - (stateRank[b.state] ?? 0);
    if (state) return state;
    if (a.state === "resolved") return b.updated - a.updated;
    const ownership = (a.assignedWallet ? 1 : 0) - (b.assignedWallet ? 1 : 0);
    if (ownership) return ownership;
    return a.updated - b.updated;
  };
  const rows = supportRows(states.support).filter((row) => (filter === "all" || row.state === filter) && (!search || (row.topic + row.email + row.message).toLowerCase().includes(search))).sort(triage);
  return cursorPage(rows, params.get("cursor") ?? undefined);
}

export async function readTraces(query: string) {
  const states = await readMachines();
  const params = new URLSearchParams(query);
  const search = String(params.get("search") ?? "").toLowerCase();
  const filter = params.get("filter") ?? "all";
  const since = Number(params.get("since") ?? 0);
  const rows = (states.usage?.rows ?? []).map(row => traceRow(row, row.wallet)).filter((row) => row.started >= since && (filter === "all" || row.status === filter) && (!params.get("model") || row.model === params.get("model")) && (!params.get("provider") || row.provider === params.get("provider")) && (!search || row.id.toLowerCase().includes(search))).sort((a, b) => b.started - a.started);
  return cursorPage(rows, params.get("cursor") ?? undefined);
}

export async function readCustomers(query: string) {
  const params = new URLSearchParams(query);
  const customers = customersFrom(await readMachines());
  const search = String(params.get("search") ?? "").replace(/^@/, "").toLowerCase();
  let rows = customers.filter((row) => (!search || row.wallet.toLowerCase().includes(search) || row.name.toLowerCase().includes(search) || row.username.toLowerCase().includes(search)) && (!params.get("flag") || row.flags.includes(String(params.get("flag")))) && (!params.get("funded") || (params.get("funded") === "funded") === row.funded) && (!params.get("active") || row.active));
  if (params.get("sort") === "spend") rows = rows.sort((a, b) => b.usage - a.usage);
  else if (params.get("sort") === "balance") rows = rows.sort((a, b) => b.balance - a.balance);
  else rows = rows.sort((a, b) => b.joined - a.joined);
  return cursorPage(rows, params.get("cursor") ?? undefined);
}

export async function reconcileProviderCosts() {
  const response = await postAdminRequest("/api/admin/provider-costs", undefined, "Provider costs could not be reconciled.");
  return z.object({ count: z.number() }).parse(response);
}

export async function setAccountSuspended({ account, suspended }: { account: string; suspended: boolean }) {
  await postMachine("admin", { type: suspended ? "suspend" : "reinstate", id: account, at: Date.now() });
}

export async function sendSupportReply({ id, body, visibility }: { id: string; body: string; visibility: "internal" | "public" }) {
  await postMachine("support", {
    type: "staffReply", id, body, visibility: visibility === "internal" ? "Internal" : "Public",
    author: await actingOperator(), now: Date.now(),
  });
}

export type TicketChange = { id: string; state: (typeof ticketStates)[keyof typeof ticketStates] } & (
  | { assignment: "keep" | "claim" | "unassign" }
  | { assignment: "assign"; assignTo: string }
);

export async function updateSupportTicket(change: TicketChange) {
  const now = Date.now();
  if (change.assignment !== "keep") {
    const wallet = change.assignment === "assign" ? change.assignTo
      : change.assignment === "claim" ? await actingOperator() : "";
    await postMachine("support", { type: "assignOwner", id: change.id, wallet, now });
  }
  await postMachine("support", { type: "setState", id: change.id, status: upperTicketState(change.state), now });
}

export type BulkSupportAction = "claim" | "unassign" | "resolve";

export async function updateSupportTickets({ ids, action }: { ids: string[]; action: BulkSupportAction }) {
  const wallet = action === "claim" ? await actingOperator() : "";
  for (const id of ids) {
    const now = Date.now();
    await postMachine("support", action === "resolve"
      ? { type: "setState", id, status: "Resolved", now }
      : { type: "assignOwner", id, wallet, now });
  }
  return { applied: ids.length, skipped: 0 };
}

export async function addCustomerNote({ account, note }: { account: string; note: string }) {
  const actor = await actingOperator();
  await postMachine("admin-crm", { type: "addNote", id: crypto.randomUUID(), account, actor, note, now: Date.now() });
}

export async function createFollowUp({ account, title, dueAt = 0 }: { account: string; title: string; dueAt?: number }) {
  const creator = await actingOperator();
  await postMachine("admin-crm", {
    type: "createTask", id: crypto.randomUUID(), activityId: crypto.randomUUID(),
    account, assignee: creator, creator, title, dueAt, summary: "Follow-up created: " + title, now: Date.now(),
  });
}

export type FollowUpAction = "complete" | "reopen";

export async function updateFollowUp(id: string, action: FollowUpAction) {
  await postMachine("admin-crm", action === "complete" ? { type: "completeTask", id, now: Date.now() } : { type: "reopenTask", id });
}

export async function setCustomerFlag({ account, flag, set }: { account: string; flag: string; set: boolean }) {
  const admin = await actingOperator();
  const action = set ? "added" : "removed";
  const details = { activityId: crypto.randomUUID(), account, flag, admin, summary: "Flag '" + flag + "' " + action, now: Date.now() };
  await postMachine("admin-crm", set ? { type: "setFlag", ...details, note: "" } : { type: "removeFlag", ...details });
}

export async function saveCustomerSegment({ name, definition }: { name: string; definition: string }) {
  const admin = await actingOperator();
  const segment = { id: crypto.randomUUID(), name, definition };
  await postMachine("admin-crm", { type: "saveSegment", ...segment, admin, now: Date.now() });
  return segment;
}

export async function deleteCustomerSegment(id: string) {
  await postMachine("admin-crm", { type: "deleteSegment", id, admin: await actingOperator() });
}

export async function adjustCustomerBalance({ account, delta, reason }: { account: string; delta: number; reason: string }) {
  await postAdminRequest("/api/admin/adjust", {
    id: crypto.randomUUID(), activityId: crypto.randomUUID(), account, delta, reason,
  }, "The adjustment was refused.");
}

export async function resetCustomerSessions(account: string) {
  await postAdminRequest("/api/admin/reset-sessions", { account }, "The session reset was refused.");
}

export async function resolveHeldCredit(review: { id: string; resolution: "release" | "settle"; charged: number; evidence: string }) {
  await postAdminRequest("/api/admin/held-credit", review, "The review could not be applied.");
}

export async function releaseReviewedVideo(review: { wallet: string; ref: string; evidence: string }) {
  await postAdminRequest("/api/admin/consumer-video/review", review, "The video review could not be applied.");
}
