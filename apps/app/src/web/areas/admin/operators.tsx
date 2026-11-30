// spec/app/admin/operators.md, "Operator roles"
import { CopyButton } from "../../../components/CopyButton.tsx";
import { Table, Button } from "@repo/ui";
import { useState, type ComponentProps } from "react";
import type { Operator } from "../../../../gen/app__admin__operators.ts";
import { shorten } from "../console/bits.tsx";
import { EmptyState, Pill, Skeleton } from "./ui.tsx";
import { readOperators } from "./api.ts";
import { useAdminRead } from "./use-admin-read.ts";

type OperatorRow = Pick<Operator, "wallet"> & {
  name: string;
  role: Lowercase<Operator["role"]>;
  lastActiveAt?: number;
  openTickets: number;
  openTasks: number;
};
type PillTone = NonNullable<ComponentProps<typeof Pill>["tone"]>;

const localTime = (date: number) => new Date(date).toLocaleString();
const roleTones: Record<OperatorRow["role"], PillTone> = {
  admin: "info",
  support: "ok",
  finance: "warn",
  member: "muted",
};

/**
 * @model spec/app/admin/index.md
 * @design packages/design-system/design.md#layout-and-effects
 */
export function AdminOperators() {
  const [revision, setRevision] = useState(0);
  const state = useAdminRead(readOperators, undefined, revision);
  const rows = state?.data;

  return (
    <section className="grid gap-4 rounded-lg border border-border bg-card p-4" aria-labelledby="operators-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="operators-heading">Operators</h2>
          <p className="text-sm text-muted-foreground">Admin, support, and finance wallets for this deployment.</p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setRevision((value) => value + 1)}
        >
          Refresh operators
        </Button>
      </div>
      {state?.error ? (
        <p className="text-sm text-destructive" role="alert">
          {state.error}
        </p>
      ) : !rows ? (
        <Skeleton rows={4} />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No operators configured"
          hint="Add wallets to SONNELY_ADMIN_WALLETS, SONNELY_SUPPORT_WALLETS, or SONNELY_FINANCE_WALLETS and redeploy. The first wallet to sign in with an empty roster becomes the bootstrap administrator."
        />
      ) : (
        <>
          <div
            className="overflow-x-auto rounded-md border border-border [@media(width<=720px)]:overflow-visible [@media(width<=720px)]:border-0 [@media(width<=720px)]:bg-transparent [@media(width<=720px)]:p-0"
            role="region"
            aria-labelledby="operators-heading"
            tabIndex={0}
          >
            <Table className="w-full" mobileCards>
              <thead>
                <tr>
                  <th>Operator</th>
                  <th>Role</th>
                  <th>Last active</th>
                  <th className="text-right tabular-nums">Open tickets</th>
                  <th className="text-right tabular-nums">Open tasks</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.wallet}>
                    <th scope="row">
                      <span className="flex min-w-0 items-center gap-1">
                        <span className="grid min-w-0" title={row.wallet}>
                          <strong className="truncate">{row.name || shorten(row.wallet)}</strong>
                          {row.name && (
                            <span className="truncate text-sm text-muted-foreground">{shorten(row.wallet)}</span>
                          )}
                        </span>
                        <CopyButton value={row.wallet} label="Copy operator wallet" />
                      </span>
                    </th>
                    <td data-label="Role">
                      <Pill tone={roleTones[row.role]}>{row.role}</Pill>
                    </td>
                    <td data-label="Last active">
                      {row.lastActiveAt === undefined ? "—" : localTime(row.lastActiveAt)}
                    </td>
                    <td className="text-right tabular-nums" data-label="Open tickets">
                      {row.openTickets.toLocaleString()}
                    </td>
                    <td className="text-right tabular-nums" data-label="Open tasks">
                      {row.openTasks.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
          <details className="rounded-md border border-border bg-card px-4 py-3">
            <summary className="cursor-pointer text-sm">
              <strong>Read-only roster</strong> — manage operators through deployment configuration
            </summary>
            <p className="mt-3 text-sm text-muted-foreground">
              Operator roles are sourced from environment variables at deploy time. There is no in-app grant
              or revoke flow: a wallet appears here once it is listed and has signed in.
            </p>
            <ul className="my-3 grid gap-2 pl-5 text-sm text-muted-foreground">
              <li>
                <code>SONNELY_ADMIN_WALLETS</code> — full access: customers, treasury, reconciliation,
                operators, and every workspace below.
              </li>
              <li>
                <code>SONNELY_SUPPORT_WALLETS</code> — the support workspace: ticket triage, assignment,
                and replies.
              </li>
              <li>
                <code>SONNELY_FINANCE_WALLETS</code> — the finance workspace: provider statement
                reconciliation.
              </li>
            </ul>
            <p className="text-sm text-muted-foreground">
              Set each variable to a comma-separated list of Solana wallets, redeploy the service, and ask
              the operator to sign in once. Remove a wallet and redeploy to revoke access. When the roster
              is empty, the first wallet to sign in becomes the bootstrap administrator.
            </p>
          </details>
          <p className="text-sm text-muted-foreground">Wallets that have not signed in cannot be assigned work yet.</p>
        </>
      )}
    </section>
  );
}
