// spec/app/admin/crm.md, "Story: Read the audit log"
import { CopyButton } from "../../../components/CopyButton.tsx";
import { Table, Select, Button, Input } from "@repo/ui";
import { useState, type ComponentProps, type FormEvent } from "react";
import { Download, Search } from "lucide-react";
import type { Audit } from "../../../../gen/app__admin.ts";
import { shorten } from "../console/bits.tsx";
import { readAudit } from "./api.ts";
import { useAdminRead } from "./use-admin-read.ts";
import { EmptyState, Pill, Skeleton } from "./ui.tsx";

type AuditRow = Pick<Audit, "actor" | "summary"> & {
  id: string;
  time: Audit["at"];
  action: Audit["act"];
  targetKind: "account";
  targetId: Audit["target"];
  meta?: unknown;
};
type AuditFilters = { action: string; actor: string; days: string; since: number };
type PillTone = NonNullable<ComponentProps<typeof Pill>["tone"]>;

const day = 86_400_000;
const utc = (value: number) => new Date(value).toISOString().replace("T", " ").slice(0, 19) + " UTC";
const sinceFor = (days: string) => (days === "all" ? 0 : Date.now() - Number(days) * day);
const actionNames = {
  "crm.note": "Note added",
  "crm.ticket": "Support request updated",
  "credit.resolve": "Held credit resolved",
  "finance.openPayout": "Profit payout prepared",
  "finance.confirmPayout": "Payout finality checked",
  "finance.savePayoutTransaction": "Payout transaction saved",
  "finance.reconcile": "Provider costs reconciled",
  "invoice.record": "Provider invoice recorded",
  "operations.alert-test": "Test alert sent",
};
const knownActions = Object.keys(actionNames);
const filterDefaults = (): AuditFilters => ({ action: "", actor: "", days: "30", since: sinceFor("30") });

function isNamedAction(action: string): action is keyof typeof actionNames {
  return action in actionNames;
}

function actionTone(action: string): PillTone {
  if (action.startsWith("crm.")) return "info";
  if (/^(credit|finance|invoice)\./.test(action)) return "warn";
  return "muted";
}

function actionLabel(action: string) {
  if (isNamedAction(action)) return actionNames[action];
  const tail = action.includes(".") ? action.slice(action.indexOf(".") + 1) : action;
  const words = tail.replaceAll(/([a-z])([A-Z])/g, "$1 $2").replaceAll(/[-_]/g, " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function formText(data: FormData, name: string) {
  const value = data.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function exportCsv(rows: AuditRow[]) {
  const cell = (value: string | number | undefined) => '"' + String(value ?? "").replaceAll('"', '""') + '"';
  const lines = [
    ["time", "actor", "action", "target_kind", "target_id", "summary", "meta"].join(","),
    ...rows.map((row) =>
      [
        new Date(row.time).toISOString(),
        row.actor,
        row.action,
        row.targetKind,
        row.targetId,
        row.summary,
        row.meta === undefined ? "" : JSON.stringify(row.meta),
      ]
        .map(cell)
        .join(","),
    ),
  ];
  const url = URL.createObjectURL(new Blob([lines.join("\n") + "\n"], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "admin-audit-" + new Date().toISOString().slice(0, 10) + ".csv";
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * @model spec/app/admin/index.md
 * @design packages/design-system/design.md#layout-and-effects
 */
export function AdminLogs() {
  const [filters, setFilters] = useState<AuditFilters>(filterDefaults);
  const [trail, setTrail] = useState<string[]>([]);
  const [revision, setRevision] = useState(0);
  const cursor = trail.at(-1);
  const params = new URLSearchParams();
  if (filters.action) params.set("action", filters.action);
  if (filters.actor) params.set("actor", filters.actor);
  if (filters.since) params.set("since", String(filters.since));
  if (cursor) params.set("cursor", cursor);
  const state = useAdminRead(readAudit, params.toString(), revision);
  const page = state?.data;
  const refresh = () => setRevision((value) => value + 1);

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setFilters((current) => ({
      ...current,
      action: formText(data, "action"),
      actor: formText(data, "actor"),
      since: sinceFor(current.days),
    }));
    setTrail([]);
  }

  return (
    <section className="grid gap-4 rounded-lg border border-border bg-card p-4" aria-labelledby="logs-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="logs-heading">Audit log</h2>
          <p className="text-sm text-muted-foreground">Privileged admin actions recorded across the workspace.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!page?.page.length}
            onClick={() => page && exportCsv(page.page)}
          >
            <Download size={14} /> Export CSV
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={refresh}>
            Refresh logs
          </Button>
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <form className="flex flex-wrap items-center gap-2" onSubmit={apply}>
          <div className="w-full sm:w-52">
            <Input
              name="action"
              list="audit-actions"
              maxLength={40}
              aria-label="Filter by action"
              placeholder="Action, e.g. crm.note"
            />
          </div>
          <datalist id="audit-actions">
            {knownActions.map((action) => (
              <option key={action} value={action} />
            ))}
          </datalist>
          <div className="w-full sm:w-64">
            <Input
              name="actor"
              maxLength={60}
              aria-label="Filter by actor wallet"
              placeholder="Actor wallet"
            />
          </div>
          <Button type="submit" variant="outline">
            <Search size={16} /> Filter
          </Button>
        </form>
        <div className="w-full sm:w-44">
          <Select
            className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
            aria-label="Time range"
            value={filters.days}
            onChange={(event) => {
              const days = event.target.value;
              setFilters((current) => ({ ...current, days, since: sinceFor(days) }));
              setTrail([]);
            }}
          >
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
            <option value="all">All time</option>
          </Select>
        </div>
      </div>
      {state?.error ? (
        <p className="text-sm text-destructive" role="alert">
          {state.error}
        </p>
      ) : !page ? (
        <Skeleton rows={8} />
      ) : (
        <>
          {page.page.length ? (
            <div
              className="overflow-x-auto rounded-md border border-border [@media(width<=720px)]:overflow-visible [@media(width<=720px)]:border-0 [@media(width<=720px)]:bg-transparent [@media(width<=720px)]:p-0"
              role="region"
              aria-labelledby="logs-heading"
              tabIndex={0}
            >
              <Table className="w-full" mobileCards>
                <thead>
                  <tr>
                    <th scope="col">Time (UTC)</th>
                    <th scope="col">Actor</th>
                    <th scope="col">Action</th>
                    <th scope="col">Target</th>
                    <th scope="col">Summary</th>
                  </tr>
                </thead>
                <tbody>
                  {page.page.map((row) => (
                    <tr key={row.id}>
                      <td data-label="Time (UTC)">{utc(row.time)}</td>
                      <td data-label="Actor">
                        <span className="flex min-w-0 items-center gap-1">
                          <code className="truncate" title={row.actor}>
                            {row.actor.length > 16 ? shorten(row.actor) : row.actor}
                          </code>
                          <CopyButton value={row.actor} label="Copy actor" />
                        </span>
                      </td>
                      <td data-label="Action">
                        <Pill tone={actionTone(row.action)}>
                          <span title={row.action}>{actionLabel(row.action)}</span>
                        </Pill>
                      </td>
                      <td data-label="Target">
                        <span className="flex min-w-0 items-center gap-1">
                          <Pill>{row.targetKind}</Pill>
                          <code className="truncate text-sm text-muted-foreground" title={row.targetId}>
                            {row.targetId.length > 16 ? shorten(row.targetId) : row.targetId}
                          </code>
                          <CopyButton value={row.targetId} label="Copy target ID" />
                        </span>
                      </td>
                      <td data-label="Summary">{row.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>
          ) : (
            <EmptyState
              title="No audit entries"
              hint="Widen the time range or clear the action and actor filters to see more."
            />
          )}
          {(trail.length > 0 || !page.isDone) && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!trail.length}
                onClick={() => setTrail(trail.slice(0, -1))}
              >
                Previous page
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page.isDone}
                onClick={() => setTrail([...trail, page.continueCursor])}
              >
                Next page
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
