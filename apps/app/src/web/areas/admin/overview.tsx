// spec/app/admin/index.md, "What the admin reads elsewhere"
import { Table, Button, cn } from "@repo/ui";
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
import { EmptyState, Skeleton, adminErrorClass, adminGridClass, adminMetricGridClass, adminPanelClass } from "./ui.tsx";
import { useAdminRead } from "./use-admin-read.ts";
import { CreditRecovery, type HeldCreditReview } from "./credit-recovery.tsx";
import { models } from "./model-display.ts";
import { readBadges, readFollowUps, readOverview, reconcileProviderCosts, releaseReviewedVideo, resolveHeldCredit } from "./api.ts";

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

type Act = (action: () => Promise<string>) => Promise<boolean>;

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
    <section className={adminPanelClass}>
      <h2>Follow-ups due</h2>
      <dl className={adminMetricGridClass}>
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
      <div className="grid min-w-0 gap-2.5">
        {ordered.slice(0, 8).map((row) => {
          const late = row.dueAt !== undefined && row.dueAt < now;
          return (
            <div key={row.id} className="flex min-w-0 items-center justify-between gap-3 rounded-md border border-border bg-popover px-3.5 py-3">
              <span className="grid min-w-0 gap-0.5 [overflow-wrap:anywhere]">
                <strong>{row.title}</strong>
                <span className={cn("text-sm", late ? "text-destructive" : "text-muted-foreground")}>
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
    <div className="w-full overflow-x-auto focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [@media(width<=600px)]:[&_td]:px-[7px] [@media(width<=600px)]:[&_th]:px-[7px] [@media(width<=600px)]:[&_th:first-child]:sticky [@media(width<=600px)]:[&_th:first-child]:left-0 [@media(width<=600px)]:[&_th:first-child]:bg-card [@media(width<=600px)]:[&_th[scope=row]]:min-w-28 [@media(width<=600px)]:[&_th[scope=row]]:whitespace-normal [@media(width<=600px)]:[&_th[scope=row]]:[overflow-wrap:anywhere]" role="region" aria-labelledby={labelledBy} tabIndex={0}>
      <Table className="[&_th[scope=row]]:max-w-40 [&_th[scope=row]]:whitespace-normal [&_th[scope=row]]:[overflow-wrap:anywhere]">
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
      </Table>
    </div>
  );
}

const attentionClass = "flex cursor-pointer appearance-none items-center gap-2.5 rounded-sm border border-l-[3px] border-border border-l-ring bg-popover px-3.5 py-2.5 text-left text-[13px] text-foreground hover:bg-secondary disabled:cursor-wait disabled:opacity-60";

function AttentionList({ attention, busy }: { attention: AttentionItem[]; busy: boolean }) {
  if (attention.length === 0) {
    return (
      <p className="rounded-sm border border-border bg-accent px-4 py-3 text-foreground [overflow-wrap:anywhere]" role="status">
        Nothing needs action right now. Support, follow-ups, payouts, and held credits are clear.
      </p>
    );
  }
  return (
    <div className="grid gap-1.5" aria-label="Needs attention">
      {attention.map((item) =>
        "href" in item ? (
          <a key={item.label} className={attentionClass} href={item.href}>
            <item.Icon className="shrink-0 text-ring" size={15} aria-hidden="true" />
            <span className="min-w-0 flex-1">{item.label}</span>
            <ArrowRight size={14} aria-hidden="true" className="shrink-0 text-muted-foreground" />
          </a>
        ) : (
          <Button variant="ghost" size="auto"
            key={item.label}
            type="button"
            className={attentionClass}
            disabled={busy}
            onClick={() => document.getElementById(item.anchor)?.scrollIntoView({ behavior: "smooth", block: "start" })}
          >
            <item.Icon className="shrink-0 text-ring" size={15} aria-hidden="true" />
            <span className="min-w-0 flex-1">{item.label}</span>
            <ArrowRight size={14} aria-hidden="true" className="shrink-0 text-muted-foreground" />
          </Button>
        ),
      )}
    </div>
  );
}

function StatCards({ data, badges }: { data: AdminOverviewData; badges: NavBadges | undefined }) {
  return (
    <dl className="m-0 grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
      <div className="grid content-start gap-1 rounded-md border border-border bg-popover px-3.5 py-3">
        <dt className="text-xs text-muted-foreground">Requests · 30d</dt>
        <dd className="font-mono text-[clamp(17px,2.2vw,24px)]/[1.15] font-semibold [overflow-wrap:anywhere]">{data.stats.requests.toLocaleString()}</dd>
        <dd className="text-[11px] text-muted-foreground">
          {data.stats.requests
            ? Math.round((data.stats.complete / data.stats.requests) * 100) + "% completed"
            : "No traffic yet"}
        </dd>
      </div>
      <div className="grid content-start gap-1 rounded-md border border-border bg-popover px-3.5 py-3">
        <dt className="text-xs text-muted-foreground">Customer spend · 30d</dt>
        <dd className="font-mono text-[clamp(17px,2.2vw,24px)]/[1.15] font-semibold [overflow-wrap:anywhere]">{creditBalance(data.stats.spendMicros)}</dd>
        <dd className="text-[11px] text-muted-foreground">
          {data.stats.input.toLocaleString()} in · {data.stats.output.toLocaleString()} out
        </dd>
      </div>
      <div className="grid content-start gap-1 rounded-md border border-border bg-popover px-3.5 py-3">
        <dt className="text-xs text-muted-foreground">USDC received · 30d</dt>
        <dd className="font-mono text-[clamp(17px,2.2vw,24px)]/[1.15] font-semibold [overflow-wrap:anywhere]">{creditBalance(data.depositMicros)}</dd>
        <dd className="text-[11px] text-muted-foreground">{data.deposits.toLocaleString()} deposits</dd>
      </div>
      <div className="grid content-start gap-1 rounded-md border border-border bg-popover px-3.5 py-3">
        <dt className="text-xs text-muted-foreground">Active wallets</dt>
        <dd className="font-mono text-[clamp(17px,2.2vw,24px)]/[1.15] font-semibold [overflow-wrap:anywhere]">{data.activeWallets.toLocaleString()}</dd>
        <dd className="text-[11px] text-muted-foreground">in 30 days</dd>
      </div>
      <div className="grid content-start gap-1 rounded-md border border-border bg-popover px-3.5 py-3">
        <dt className="text-xs text-muted-foreground">New workspaces · 14d</dt>
        <dd className="font-mono text-[clamp(17px,2.2vw,24px)]/[1.15] font-semibold [overflow-wrap:anywhere]">{data.activation ? data.activation.joined.toLocaleString() : "—"}</dd>
        <dd className="text-[11px] text-muted-foreground">{data.activation ? data.activation.funded + " funded" : ""}</dd>
      </div>
      <div className="grid content-start gap-1 rounded-md border border-border bg-popover px-3.5 py-3">
        <dt className="text-xs text-muted-foreground">Open support</dt>
        <dd className="font-mono text-[clamp(17px,2.2vw,24px)]/[1.15] font-semibold [overflow-wrap:anywhere]">{badges === undefined ? "—" : badges.openTickets.toLocaleString()}</dd>
        <dd className="text-[11px] text-muted-foreground">{data.tickets.toLocaleString()} in 30d</dd>
      </div>
    </dl>
  );
}

function OverviewQueues({ data, busy, act }: { data: AdminOverviewData; busy: boolean; act: Act }) {
  const reviewCredit = ({ id, kind, wallet, videoRef, resolution, charged, held, evidence }: HeldCreditReview) => act(async () => {
    if (kind === "video") {
      if (videoRef === undefined) throw new Error("The video reference is missing.");
      await releaseReviewedVideo({ wallet, ref: videoRef, evidence });
      return "Video reservation returned to the account.";
    }
    if (charged === null || charged > held)
      throw new Error("Enter a positive USDC amount up to " + creditBalance(held) + ".");
    await resolveHeldCredit({ id, resolution, charged, evidence });
    return resolution === "release"
      ? "Credits returned to the account."
      : "Final charge recorded and remaining credits returned.";
  });

  return (
    <div className={adminGridClass}>
      <div id="admin-recovery" className="min-w-0 [@media(width>850px)]:col-span-2">
        <CreditRecovery data={data.creditRecovery} busy={busy} onResolve={reviewCredit} />
      </div>
      <FollowUpsDue />
      <section className={adminPanelClass}>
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
    <section className={adminPanelClass}>
      <h2>New workspaces · Last 14 days</h2>
      {activation.capped && <p className="text-sm text-muted-foreground">Showing the most recent 200 workspaces.</p>}
      <dl className={adminMetricGridClass}>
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
    <section className={adminPanelClass}>
      <h2>Activity over 30 days</h2>
      <dl className={adminMetricGridClass}>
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
    <section className={adminPanelClass}>
      <h2>UsageMax receipts</h2>
      {gateway.state === "unavailable" ? (
        <p className="text-sm text-muted-foreground">UsageMax reporting is unavailable. Local activity is shown above.</p>
      ) : (
        <>
          <dl className={adminMetricGridClass}>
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
    <section className={adminPanelClass} id="admin-treasury">
      <h2>Treasury</h2>
      <dl className={adminMetricGridClass}>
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
    <section className={cn(adminPanelClass, "[@media(width>850px)]:col-span-2")}>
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
        <details className="mt-2">
          <summary className="cursor-pointer py-1.5 text-sm text-muted-foreground">
            {inference.extra.length} model{inference.extra.length === 1 ? "" : "s"} with no traffic
          </summary>
          <ModelTable rows={inference.extra} labelledBy="admin-inference-by-model" />
        </details>
      )}
    </section>
  );
}

/**
 * @model spec/app/admin/index.md
 * @design packages/design-system/design.md#layout-and-effects
 */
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
      return true;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The admin action failed.");
      return false;
    } finally {
      setMutating(false);
    }
  }

  if (!data) {
    if (read?.error && revision > 0) {
      return <p className={adminErrorClass} role="alert">The action was saved, but platform activity could not be refreshed. {read.error}</p>;
    }
    return read?.error ? (
      <p className="text-sm text-muted-foreground" role="status">
        Platform activity is unavailable.
      </p>
    ) : (
      <section className={adminPanelClass} aria-label="Loading platform activity">
        <Skeleton rows={8} />
      </section>
    );
  }

  const heldRequests = data.creditRecovery?.held.length ?? 0;
  const attention = attentionItems(data, badges, heldRequests);
  const inference = metricRows(data);

  return (
    <div className="grid min-w-0 gap-[18px]">
      {error && (
        <p className={adminErrorClass} role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="rounded-sm border border-border bg-accent px-3.5 py-[11px] text-foreground [overflow-wrap:anywhere]" role="status">
          {notice}
        </p>
      )}
      <AttentionList attention={attention} busy={busy} />
      <StatCards data={data} badges={badges} />
      <OverviewQueues data={data} busy={busy} act={act} />
      <div className={adminGridClass}>
        {data.activation && <ActivationPanel activation={data.activation} />}
        <ActivityPanel data={data} />
        {data.gateway && <GatewayPanel gateway={data.gateway} />}
        <TreasuryPanel data={data} busy={busy} act={act} />
        <InferencePanel inference={inference} />
      </div>
    </div>
  );
}
