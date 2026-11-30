// spec/app/admin/index.md, "What the admin reads elsewhere"
import { Button } from "@repo/ui";
import { useState, type ComponentProps } from "react";
import {
  ArrowRight,
  CalendarClock,
  Landmark,
  LifeBuoy,
  RefreshCw,
  ShieldAlert,
  type LucideIcon,
} from "lucide-react";
import { creditBalance, shorten } from "../console/bits.tsx";
import { EmptyState, Skeleton } from "./ui.tsx";
import { useAdminRead } from "./use-admin-read.ts";
import { CreditRecovery } from "./credit-recovery.tsx";
import { models } from "./model-display.ts";
import { readBadges, readFollowUps, readOverview, reconcileProviderCosts } from "./api.ts";

type ModelMetric = {
  requests: number;
  complete: number;
  failed: number;
  held: number;
  spendMicros: number;
};

type Payout = {
  reference: string;
  recipient: string;
  treasury: string;
  cluster: "mainnet";
  amount: number;
  signature?: string;
};

export type AdminOverviewData = {
  stats: {
    requests: number;
    complete: number;
    failed: number;
    held: number;
    input: number;
    output: number;
    spendMicros: number;
  };
  deposits: number;
  depositMicros: number;
  activeWallets: number;
  tickets: number;
  activation: {
    joined: number;
    accepted: number;
    finishedSetup: number;
    startedFunding: number;
    funded: number;
    active: number;
    capped: boolean;
  } | null;
  creditRecovery: ComponentProps<typeof CreditRecovery>["data"];
  creditLiability: number | null;
  treasuryMicros: number | null;
  gateway?: {
    state: "ready";
    count: number;
    completed: number;
    errors: number;
    cancelled: number;
    from: string;
    through: string;
    fetchedAt: number;
    latestSettledAt: number | null;
    truncated: boolean;
    latestReceiptUrl?: string;
  } | { state: "unavailable" } | { state: "disabled" };
  payouts: Payout[];
  finance?: {
    reconciled: number;
    customerMicros: number;
    providerNano: number;
    pending: number;
    canReconcile: boolean;
  };
  models: Record<string, ModelMetric | undefined>;
  truncated: boolean;
};

export type NavBadges = { openTickets: number; overdueTasks: number };

type Act = (action: () => Promise<string>) => Promise<void>;

export function useNavBadges(authorized: boolean) {
  const state = useAdminRead(authorized ? readBadges : undefined, undefined);
  return state?.data;
}

function FollowUpsDue() {
  const state = useAdminRead(readFollowUps, undefined);
  if (!state?.data?.length) return null;
  const rows = state.data;
  const now = state.readAt ?? 0;
  const week = now + 7 * 86_400_000;
  const overdue = rows.filter((row) => row.dueAt !== undefined && row.dueAt < now).length;
  const dueSoon = rows.filter(
    (row) => row.dueAt !== undefined && row.dueAt >= now && row.dueAt <= week,
  ).length;
  const ordered = [...rows].sort(
    (a, b) => (a.dueAt ?? Number.MAX_SAFE_INTEGER) - (b.dueAt ?? Number.MAX_SAFE_INTEGER),
  );
  return (
    <section data-admin-overview-style="panel stack">
      <h2>Follow-ups due</h2>
      <dl data-admin-overview-style="admin-metrics">
        <div>
          <dt>Overdue</dt>
          <dd>{overdue.toLocaleString()}</dd>
        </div>
        <div>
          <dt>Next 7 days</dt>
          <dd>{dueSoon.toLocaleString()}</dd>
        </div>
        <div>
          <dt>Open</dt>
          <dd>{rows.length.toLocaleString()}</dd>
        </div>
      </dl>
      <div data-admin-overview-style="crm-records">
        {ordered.slice(0, 8).map((row) => {
          const late = row.dueAt !== undefined && row.dueAt < now;
          return (
            <div key={row.id} data-admin-overview-style="crm-record crm-task">
              <span>
                <strong>{row.title}</strong>
                <span className="text-sm text-muted-foreground" data-admin-overview-overdue={late || undefined}>
                  {row.name || shorten(row.wallet)} ·{" "}
                  {row.dueAt === undefined ? "No due date" : "Due " + new Date(row.dueAt).toLocaleString()}
                  {late ? " · Overdue" : ""}
                </span>
              </span>
              <Button asChild size="sm" variant="outline">
                <a href="/console/admin/customers">Open customers</a>
              </Button>
            </div>
          );
        })}
      </div>
      {rows.length > 8 && <p className="text-sm text-muted-foreground">Showing the 8 most urgent follow-ups.</p>}
    </section>
  );
}

type AttentionItem = {
  Icon: LucideIcon;
  label: string;
} & ({ href: string } | { anchor: string });

function attentionItems(data: AdminOverviewData, badges: NavBadges | undefined, heldRequests: number) {
  const unsignedPayouts = data.payouts.filter((payout) => !payout.signature).length;
  const items: AttentionItem[] = [];
  if (badges?.openTickets) {
    items.push({
      Icon: LifeBuoy,
      label: badges.openTickets + " support request" + (badges.openTickets === 1 ? "" : "s") + " open",
      href: "/console/admin/support",
    });
  }
  if (badges?.overdueTasks) {
    items.push({
      Icon: CalendarClock,
      label: badges.overdueTasks + " follow-up" + (badges.overdueTasks === 1 ? "" : "s") + " overdue",
      href: "/console/admin/customers",
    });
  }
  if (unsignedPayouts) {
    items.push({
      Icon: Landmark,
      label:
        unsignedPayouts +
        " payout" +
        (unsignedPayouts === 1 ? "" : "s") +
        " awaiting treasury approval",
      anchor: "admin-payouts",
    });
  }
  if (data.finance?.pending) {
    items.push({ Icon: RefreshCw, label: "Provider costs awaiting reconciliation", anchor: "admin-treasury" });
  }
  if (heldRequests) {
    items.push({
      Icon: ShieldAlert,
      label: heldRequests + " held request" + (heldRequests === 1 ? "" : "s") + " awaiting resolution",
      anchor: "admin-recovery",
    });
  }
  return items;
}

function metricRows(data: AdminOverviewData) {
  const rows = models.map(({ id, name }) => ({ id, name, metric: data.models[id] }));
  const active = rows.filter(
    ({ metric }) =>
      metric && (metric.requests > 0 || metric.complete > 0 || metric.failed > 0 || metric.held > 0 || metric.spendMicros > 0),
  );
  const extra = rows.filter((row) => !active.includes(row));
  return { active, extra };
}

function ModelTable({ rows, labelledBy }: { rows: ReturnType<typeof metricRows>["active"]; labelledBy: string }) {
  return (
    <div data-admin-overview-style="table-wrap workspace-data-table" role="region" aria-labelledby={labelledBy} tabIndex={0}>
      <table>
        <thead>
          <tr>
            <th>Model</th>
            <th className="text-right tabular-nums">Requests</th>
            <th className="text-right tabular-nums">Completed</th>
            <th className="text-right tabular-nums">Failed</th>
            <th className="text-right tabular-nums">Held</th>
            <th className="text-right tabular-nums">Spend</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ id, name, metric }) => (
            <tr key={id}>
              <th scope="row">{name}</th>
              <td className="text-right tabular-nums">{(metric?.requests ?? 0).toLocaleString()}</td>
              <td className="text-right tabular-nums">{(metric?.complete ?? 0).toLocaleString()}</td>
              <td className="text-right tabular-nums">{(metric?.failed ?? 0).toLocaleString()}</td>
              <td className="text-right tabular-nums">{(metric?.held ?? 0).toLocaleString()}</td>
              <td className="text-right tabular-nums">{creditBalance(metric?.spendMicros ?? 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AttentionList({ attention, busy }: { attention: AttentionItem[]; busy: boolean }) {
  if (attention.length === 0) {
    return (
      <p data-admin-overview-style="status admin-clear" role="status">
        Nothing needs action right now. Support, follow-ups, payouts, and held credits are clear.
      </p>
    );
  }
  return (
    <div data-admin-overview-style="admin-attention" aria-label="Needs attention">
      {attention.map((item) =>
        "href" in item ? (
          <a key={item.label} data-admin-overview-style="attention-row" href={item.href}>
            <item.Icon size={15} aria-hidden="true" />
            <span>{item.label}</span>
            <ArrowRight size={14} aria-hidden="true" data-admin-overview-style="attention-arrow" />
          </a>
        ) : (
          <button
            key={item.label}
            type="button"
            data-admin-overview-style="attention-row"
            disabled={busy}
            onClick={() => document.getElementById(item.anchor)?.scrollIntoView({ behavior: "smooth", block: "start" })}
          >
            <item.Icon size={15} aria-hidden="true" />
            <span>{item.label}</span>
            <ArrowRight size={14} aria-hidden="true" data-admin-overview-style="attention-arrow" />
          </button>
        ),
      )}
    </div>
  );
}

function StatCards({ data, badges }: { data: AdminOverviewData; badges: NavBadges | undefined }) {
  return (
    <dl data-admin-overview-style="stat-cards">
      <div>
        <dt>Requests · 30d</dt>
        <dd>{data.stats.requests.toLocaleString()}</dd>
        <dd data-admin-overview-style="stat-sub">
          {data.stats.requests
            ? Math.round((data.stats.complete / data.stats.requests) * 100) + "% completed"
            : "No traffic yet"}
        </dd>
      </div>
      <div>
        <dt>Customer spend · 30d</dt>
        <dd>{creditBalance(data.stats.spendMicros)}</dd>
        <dd data-admin-overview-style="stat-sub">
          {data.stats.input.toLocaleString()} in · {data.stats.output.toLocaleString()} out
        </dd>
      </div>
      <div>
        <dt>USDC received · 30d</dt>
        <dd>{creditBalance(data.depositMicros)}</dd>
        <dd data-admin-overview-style="stat-sub">{data.deposits.toLocaleString()} deposits</dd>
      </div>
      <div>
        <dt>Active wallets</dt>
        <dd>{data.activeWallets.toLocaleString()}</dd>
        <dd data-admin-overview-style="stat-sub">in 30 days</dd>
      </div>
      <div>
        <dt>New workspaces · 14d</dt>
        <dd>{data.activation ? data.activation.joined.toLocaleString() : "—"}</dd>
        <dd data-admin-overview-style="stat-sub">{data.activation ? data.activation.funded + " funded" : ""}</dd>
      </div>
      <div>
        <dt>Open support</dt>
        <dd>{badges === undefined ? "—" : badges.openTickets.toLocaleString()}</dd>
        <dd data-admin-overview-style="stat-sub">{data.tickets.toLocaleString()} in 30d</dd>
      </div>
    </dl>
  );
}

function OverviewQueues({ data, busy, act }: { data: AdminOverviewData; busy: boolean; act: Act }) {
  return (
    <div data-admin-overview-style="admin-grid">
      <FollowUpsDue />
      <div id="admin-recovery">
        <CreditRecovery data={data.creditRecovery} busy={busy} act={act} />
      </div>
      <section data-admin-overview-style="panel stack">
        <h2 id="admin-payouts">Profit payouts</h2>
        <p className="text-sm text-muted-foreground">
          Payout preparation, treasury approval and finality verification live on the payouts surface.
        </p>
        <div data-site-actions="">
          <Button asChild variant="outline">
            <a href="/console/admin/payouts">Open payouts</a>
          </Button>
        </div>
      </section>
    </div>
  );
}

function ActivationPanel({ activation }: { activation: NonNullable<AdminOverviewData["activation"]> }) {
  return (
    <section data-admin-overview-style="panel stack">
      <h2>New workspaces · Last 14 days</h2>
      {activation.capped && <p className="text-sm text-muted-foreground">Showing the most recent 200 workspaces.</p>}
      <dl data-admin-overview-style="admin-metrics">
        {(
          [
            ["Wallets signed in", activation.joined],
            ["Terms accepted", activation.accepted],
            ["Setup completed", activation.finishedSetup],
            ["USDC checkout started", activation.startedFunding],
            ["Credits added", activation.funded],
            ["First paid request", activation.active],
          ] as const
        ).map(([label, count]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{count.toLocaleString()}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function ActivityPanel({ data }: { data: AdminOverviewData }) {
  return (
    <section data-admin-overview-style="panel stack">
      <h2>Activity over 30 days</h2>
      <dl data-admin-overview-style="admin-metrics">
        <div>
          <dt>Requests</dt>
          <dd>{data.stats.requests.toLocaleString()}</dd>
        </div>
        <div>
          <dt>Completed</dt>
          <dd>{data.stats.complete.toLocaleString()}</dd>
        </div>
        <div>
          <dt>Failed</dt>
          <dd>{data.stats.failed.toLocaleString()}</dd>
        </div>
        <div>
          <dt>Open reservations</dt>
          <dd>{data.stats.held.toLocaleString()}</dd>
        </div>
        <div>
          <dt>Input tokens</dt>
          <dd>{data.stats.input.toLocaleString()}</dd>
        </div>
        <div>
          <dt>Output tokens</dt>
          <dd>{data.stats.output.toLocaleString()}</dd>
        </div>
        <div>
          <dt>Active wallets</dt>
          <dd>{data.activeWallets.toLocaleString()}</dd>
        </div>
        <div>
          <dt>Support requests</dt>
          <dd>{data.tickets.toLocaleString()}</dd>
        </div>
        <div>
          <dt>Finalized deposits</dt>
          <dd>{data.deposits.toLocaleString()}</dd>
        </div>
        <div>
          <dt>USDC received</dt>
          <dd>{creditBalance(data.depositMicros)}</dd>
        </div>
        <div>
          <dt>Customer inference spend</dt>
          <dd>{creditBalance(data.stats.spendMicros)}</dd>
        </div>
      </dl>
      {data.truncated && (
        <p className="text-sm text-muted-foreground">Activity is based on the 1,000 newest records of each type in this window.</p>
      )}
    </section>
  );
}

function GatewayPanel({ gateway }: { gateway: NonNullable<AdminOverviewData["gateway"]> }) {
  if (gateway.state === "disabled") return null;
  return (
    <section data-admin-overview-style="panel stack">
      <h2>UsageMax receipts</h2>
      {gateway.state === "unavailable" ? (
        <p className="text-sm text-muted-foreground">UsageMax reporting is unavailable. Local activity is shown above.</p>
      ) : (
        <>
          <dl data-admin-overview-style="admin-metrics">
            <div>
              <dt>Receipts returned</dt>
              <dd>{gateway.count.toLocaleString()}</dd>
            </div>
            <div>
              <dt>Completed</dt>
              <dd>{gateway.completed.toLocaleString()}</dd>
            </div>
            <div>
              <dt>Errors</dt>
              <dd>{gateway.errors.toLocaleString()}</dd>
            </div>
            <div>
              <dt>Cancelled</dt>
              <dd>{gateway.cancelled.toLocaleString()}</dd>
            </div>
          </dl>
          <p className="text-sm text-muted-foreground">
            From {gateway.from} through {gateway.through} UTC. Refreshed{" "}
            {new Date(gateway.fetchedAt).toLocaleString()}.
          </p>
          <p className="text-sm text-muted-foreground">
            {gateway.latestSettledAt === null
              ? "No receipts returned in this window."
              : "Latest settlement " + new Date(gateway.latestSettledAt).toLocaleString() + "."}
          </p>
          {gateway.truncated && (
            <p className="text-sm text-muted-foreground">Counts cover the returned receipts. More receipts exist in this window.</p>
          )}
          {gateway.latestReceiptUrl && (
            <a className="text-sm text-muted-foreground" href={gateway.latestReceiptUrl}>
              Open latest receipt in UsageMax
            </a>
          )}
          <p className="text-sm text-muted-foreground">Analytics powered by UsageMax</p>
        </>
      )}
    </section>
  );
}

function TreasuryPanel({ data, busy, act }: { data: AdminOverviewData; busy: boolean; act: Act }) {
  return (
    <section data-admin-overview-style="panel stack" id="admin-treasury">
      <h2>Treasury</h2>
      <dl data-admin-overview-style="admin-metrics">
        <div>
          <dt>Finalized treasury USDC</dt>
          <dd>{data.treasuryMicros === null ? "—" : creditBalance(data.treasuryMicros)}</dd>
        </div>
        <div>
          <dt>Credits and open reservations</dt>
          <dd>{data.creditLiability === null ? "—" : creditBalance(data.creditLiability)}</dd>
        </div>
        {data.finance && (
          <>
            <div>
              <dt>Pending cost reports</dt>
              <dd>{data.finance.pending.toLocaleString()}</dd>
            </div>
            <div>
              <dt>Reconciled requests</dt>
              <dd>{data.finance.reconciled.toLocaleString()}</dd>
            </div>
            <div>
              <dt>Reconciled charges</dt>
              <dd>{creditBalance(data.finance.customerMicros)}</dd>
            </div>
            <div>
              <dt>Verified NEAR cost</dt>
              <dd>${(data.finance.providerNano / 1e9).toFixed(9)}</dd>
            </div>
          </>
        )}
      </dl>
      <div data-site-actions="">
        {data.finance?.canReconcile && (
          <Button
            type="button"
            variant="outline"
            disabled={busy || data.finance.pending === 0}
            onClick={() => void act(async () => {
              const { count } = await reconcileProviderCosts();
              return `${count.toLocaleString()} provider cost reports recorded.`;
            })}
          >
            Reconcile NEAR costs
          </Button>
        )}
        <Button asChild>
          <a href="/console/admin/payouts">Open payouts</a>
        </Button>
      </div>
    </section>
  );
}

function InferencePanel({ inference }: { inference: ReturnType<typeof metricRows> }) {
  return (
    <section data-admin-overview-style="panel breakdown">
      <h2 id="admin-inference-by-model">Inference by model</h2>
      {inference.active.length ? (
        <ModelTable rows={inference.active} labelledBy="admin-inference-by-model" />
      ) : (
        <EmptyState
          title="No inference traffic"
          hint="Models with requests, failures, held credit, or spend in this window will appear here."
        />
      )}
      {inference.extra.length > 0 && inference.active.length > 0 && (
        <details data-admin-overview-style="admin-zero-rows">
          <summary className="text-sm text-muted-foreground">
            {inference.extra.length} model{inference.extra.length === 1 ? "" : "s"} with no traffic
          </summary>
          <ModelTable rows={inference.extra} labelledBy="admin-inference-by-model" />
        </details>
      )}
    </section>
  );
}

export function AdminOverview({ badges }: { wallet: string; badges: NavBadges | undefined }) {
  const [revision, setRevision] = useState(0);
  const read = useAdminRead(readOverview, undefined, revision);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [mutating, setMutating] = useState(false);
  const busy = mutating || read?.revision !== revision;
  const data = read?.data;

  async function act(action: () => Promise<string>) {
    setMutating(true);
    setError("");
    setNotice("");
    try {
      setNotice(await action());
      setRevision((value) => value + 1);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The admin action failed.");
    } finally {
      setMutating(false);
    }
  }

  if (!data) {
    if (read?.error && revision > 0) {
      return <p data-admin-overview-style="error" role="alert">The action was saved, but platform activity could not be refreshed. {read.error}</p>;
    }
    return read?.error ? (
      <p className="text-sm text-muted-foreground" role="status">
        Platform activity is unavailable.
      </p>
    ) : (
      <section data-admin-overview-style="panel stack" aria-label="Loading platform activity">
        <Skeleton rows={8} />
      </section>
    );
  }

  const heldRequests = data.creditRecovery?.held.length ?? 0;
  const attention = attentionItems(data, badges, heldRequests);
  const inference = metricRows(data);

  return (
    <div data-admin-overview-style="admin-overview">
      {error && (
        <p data-admin-overview-style="error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p data-admin-overview-style="status" role="status">
          {notice}
        </p>
      )}
      <AttentionList attention={attention} busy={busy} />
      <StatCards data={data} badges={badges} />
      <OverviewQueues data={data} busy={busy} act={act} />
      <div data-admin-overview-style="admin-grid">
        {data.activation && <ActivationPanel activation={data.activation} />}
        <ActivityPanel data={data} />
        {data.gateway && <GatewayPanel gateway={data.gateway} />}
        <TreasuryPanel data={data} busy={busy} act={act} />
        <InferencePanel inference={inference} />
      </div>
    </div>
  );
}
