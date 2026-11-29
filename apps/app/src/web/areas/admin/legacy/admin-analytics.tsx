// spec/app/usage.md, "Story: Roll usage up"
import { cn } from "@repo/ui";
import { useState } from "react";
import type { Customer } from "../../../../../gen/app__admin__crm.ts";
import { models, shorten, usd } from "./lib/models.ts";
import { providerNames, type ProviderId } from "./lib/provider-catalog.ts";
import { EmptyState, Skeleton } from "./admin/ui.tsx";
import { useCrm } from "./admin/shared.tsx";
import { CopyButton } from "./shared.tsx";

type Spend = { requests: number; spend: number };
type DailyActivity = Spend & {
  day: string;
  completed: number;
  signups: number;
  deposits: number;
  depositUsd: number;
};
type Analytics = {
  days: DailyActivity[];
  topModels: (Spend & { model: string })[];
  topCustomers: (Spend & Pick<Customer, "id" | "wallet" | "name" | "username">)[];
  providerSplit: { provider: ProviderId; requests: number }[];
  truncated: boolean;
};
type Point = { day: string; value: number };
type AnalyticsRange = 7 | 30 | 90;

const ranges: readonly { value: AnalyticsRange; label: string }[] = [
  { value: 7, label: "Last 7 days" },
  { value: 30, label: "Last 30 days" },
  { value: 90, label: "Last 90 days" },
];
const selectClass = "h-9 rounded-md border border-input bg-background px-2 text-sm";
const panelClass = "grid gap-4 rounded-lg border border-border bg-card p-4";
const tableWrapClass = "overflow-x-auto rounded-md border border-border";

const analyticsRange = (value: string): AnalyticsRange => {
  if (value === "7") return 7;
  if (value === "90") return 90;
  return 30;
};
const dayLabel = (day: string) =>
  new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" }).format(
    Date.parse(day),
  );
const modelName = (id: string) => models.find((item) => item.id === id)?.name ?? id;

function Series({
  title,
  points,
  format = (value: number) => value.toLocaleString(),
}: {
  title: string;
  points: Point[];
  format?: (value: number) => string;
}) {
  const firstActivity = points.findIndex((point) => point.value > 0);
  const shown = firstActivity > 0 ? points.slice(firstActivity) : points;
  if (!shown.length) return null;
  const high = Math.max(1, ...shown.map((point) => point.value));
  const peak = shown.reduce((top, point) => (point.value > top.value ? point : top), shown[0]);
  return (
    <section className={panelClass}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2>{title}</h2>
        <span className="text-sm text-muted-foreground">
          Peak {format(peak.value)} · {dayLabel(peak.day)}
        </span>
      </div>
      <div
        className="grid h-32 grid-flow-col auto-cols-fr items-end gap-px"
        role="img"
        aria-label={title + " by UTC day"}
      >
        {shown.map((point) => (
          <span
            key={point.day}
            title={dayLabel(point.day) + " · " + format(point.value)}
            className={cn("block rounded-t-sm", point.value ? "bg-primary/70" : "bg-muted")}
            style={{ height: point.value ? Math.max(1, (point.value / high) * 100) + "%" : "1px" }}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-start justify-between gap-3 text-sm text-muted-foreground">
        <span>{dayLabel(shown[0].day)}</span>
        {firstActivity > 0 && <span>quiet before {dayLabel(shown[0].day)}</span>}
        <span>{dayLabel(shown[shown.length - 1].day)}</span>
      </div>
    </section>
  );
}

export function AdminAnalytics() {
  const [range, setRange] = useState<AnalyticsRange>(30);
  const state = useCrm<Analytics>("admin-crm?view=analytics&days=" + range, 0);
  const data = state?.data;
  const totals = data?.days.reduce(
    (sum, day) => ({
      requests: sum.requests + day.requests,
      completed: sum.completed + day.completed,
      spend: sum.spend + day.spend,
      signups: sum.signups + day.signups,
      deposits: sum.deposits + day.deposits,
      depositUsd: sum.depositUsd + day.depositUsd,
    }),
    { requests: 0, completed: 0, spend: 0, signups: 0, deposits: 0, depositUsd: 0 },
  );
  const providerTotal = data?.providerSplit.reduce((sum, row) => sum + row.requests, 0) ?? 0;
  return (
    <>
      <section className={panelClass} aria-labelledby="admin-analytics-heading">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="admin-analytics-heading">Analytics</h2>
            <p className="text-sm text-muted-foreground">Platform requests, spend, signups, and deposits by UTC day.</p>
          </div>
          <label className="grid gap-1 text-sm">
            Date range
            <select
              className={selectClass}
              value={range}
              onChange={(event) => setRange(analyticsRange(event.target.value))}
            >
              {ranges.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        {state?.error ? (
          <p className="text-sm text-destructive" role="alert">
            {state.error}
          </p>
        ) : !data || !totals ? (
          <Skeleton rows={5} />
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {[
                ["Requests", totals.requests.toLocaleString()],
                [
                  "Completed rate",
                  totals.requests
                    ? Math.round((totals.completed / totals.requests) * 100) + "%"
                    : "—",
                ],
                ["Spend", usd(totals.spend)],
                ["Signups", totals.signups.toLocaleString()],
                ["USDC deposited", usd(totals.depositUsd)],
              ].map(([label, value]) => (
                <div className="grid gap-1 rounded-md border border-border bg-background p-3" key={label}>
                  <span className="text-sm text-muted-foreground">{label}</span>
                  <strong className="text-xl tabular-nums">{value}</strong>
                </div>
              ))}
            </div>
            {data.truncated && (
              <p className="text-sm text-muted-foreground">
                Totals cover the 2,000 most recent records of each type in this range.
              </p>
            )}
          </>
        )}
      </section>
      {data && totals && (
        <>
          <Series
            title="Requests per day"
            points={data.days.map((day) => ({ day: day.day, value: day.requests }))}
          />
          <Series
            title="Spend per day"
            points={data.days.map((day) => ({ day: day.day, value: day.spend }))}
            format={usd}
          />
          <Series
            title="Signups per day"
            points={data.days.map((day) => ({ day: day.day, value: day.signups }))}
          />
          <Series
            title="Deposits per day"
            points={data.days.map((day) => ({ day: day.day, value: day.deposits }))}
          />
          <section className={panelClass}>
            <h2 id="analytics-top-customers">Top customers by spend</h2>
            {data.topCustomers.length ? (
              <div
                className={tableWrapClass}
                role="region"
                aria-labelledby="analytics-top-customers"
                tabIndex={0}
              >
                <table className="w-full">
                  <thead>
                    <tr>
                      <th>Customer</th>
                      <th className="text-right tabular-nums">Spend</th>
                      <th className="text-right tabular-nums">Requests</th>
                      <th>Wallet</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.topCustomers.map((row) => (
                      <tr key={row.id}>
                        <th scope="row">
                          <span className="grid min-w-0" title={row.wallet}>
                            <strong className="truncate">
                              {row.name || (row.username ? "@" + row.username : shorten(row.wallet))}
                            </strong>
                            <span className="truncate text-sm text-muted-foreground">
                              {row.name && row.username ? "@" + row.username + " · " : ""}
                              {shorten(row.wallet)}
                            </span>
                          </span>
                        </th>
                        <td className="text-right tabular-nums">{usd(row.spend)}</td>
                        <td className="text-right tabular-nums">{row.requests.toLocaleString()}</td>
                        <td>
                          <CopyButton value={row.wallet} label="Copy customer wallet" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState
                title="No customer spend"
                hint="Customers with completed, costed requests in this range will appear here."
              />
            )}
          </section>
          <section className={panelClass}>
            <h2 id="analytics-top-models">Top models by spend</h2>
            {data.topModels.length ? (
              <div
                className={tableWrapClass}
                role="region"
                aria-labelledby="analytics-top-models"
                tabIndex={0}
              >
                <table className="w-full">
                  <thead>
                    <tr>
                      <th>Model</th>
                      <th className="text-right tabular-nums">Spend</th>
                      <th className="text-right tabular-nums">Requests</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.topModels.map((row) => (
                      <tr key={row.model}>
                        <th scope="row">{modelName(row.model)}</th>
                        <td className="text-right tabular-nums">{usd(row.spend)}</td>
                        <td className="text-right tabular-nums">{row.requests.toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState
                title="No model spend"
                hint="Completed requests with recorded provider cost will appear here."
              />
            )}
          </section>
          <section className={panelClass}>
            <h2 id="analytics-provider-split">Provider split</h2>
            {data.providerSplit.length ? (
              <div
                className={tableWrapClass}
                role="region"
                aria-labelledby="analytics-provider-split"
                tabIndex={0}
              >
                <table className="w-full">
                  <thead>
                    <tr>
                      <th>Provider</th>
                      <th className="text-right tabular-nums">Requests</th>
                      <th className="text-right tabular-nums">Share</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.providerSplit.map((row) => (
                      <tr key={row.provider}>
                        <th scope="row">{providerNames[row.provider] ?? row.provider}</th>
                        <td className="text-right tabular-nums">{row.requests.toLocaleString()}</td>
                        <td className="text-right tabular-nums">
                          {providerTotal
                            ? Math.round((row.requests / providerTotal) * 100) + "%"
                            : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState
                title="No requests"
                hint="Provider traffic will appear here once requests complete in this range."
              />
            )}
          </section>
        </>
      )}
    </>
  );
}
