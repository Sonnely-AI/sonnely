// spec/app/admin/crm.md, "Story: Review customers"; spec/app/admin/index.md, "Story: Moderate accounts"; spec/app/session.md, "A reset ends the target wallet's sessions present at approval"; spec/app/keys.md, "Story: Revoke a key"
import { CopyButton } from "../../../../components/CopyButton.tsx";
import { Table, Button, Input, Textarea, cn } from "@repo/ui";
import { useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { creditBalance, parseCreditAmount } from "../../billing/shared.tsx";
import { shorten } from "../../console/bits.tsx";
import {
  addCustomerNote, adjustCustomerBalance, createFollowUp, readCustomer, readCustomerFlags, readFlags,
  resetCustomerSessions, setAccountSuspended, setCustomerFlag, updateFollowUp, type FollowUpAction,
} from "../api.ts";
import { useAdminRead } from "../use-admin-read.ts";
import { revokeCustomerKey } from "../data.ts";
import {
  CrmSection,
  Identity,
  localTime,
  type CustomerDetail,
  type Task,
} from "./shared.tsx";
import { TicketList } from "../support.tsx";
import { TraceList } from "../traces.tsx";
import { customerAvatarTone } from "./customers.tsx";
import { Pill, Skeleton } from "../ui.tsx";

type PendingAction = { kind: "suspend" } | { kind: "sessions" } | { kind: "key"; id: string; name: string };
type RecordTab = "activity" | "requests" | "billing" | "support" | "keys" | "notes";

const panelClass = "grid gap-4 rounded-lg border border-border bg-card p-4";
const calloutClass = "grid gap-4 rounded-lg border border-border bg-accent/40 p-4";
const errorClass = "text-sm text-destructive";
const statusClass = "text-sm text-ok";
const mutedClass = "text-sm text-muted-foreground";
const actionsClass = "flex flex-wrap items-center gap-2";
const formClass = "grid justify-items-start gap-3";
const labelClass = "grid w-full gap-1 text-sm font-medium";
const factsClass = "grid gap-x-4 gap-y-3 sm:grid-cols-2 xl:grid-cols-3";
const tableWrapClass = "overflow-x-auto rounded-md border border-border";
const activityListClass = "list-none divide-y divide-border";
const activityItemClass = "py-2";
const badgeClass = "rounded-full bg-primary px-1.5 py-0.5 text-[11px] font-semibold text-primary-foreground";

function formText(fields: FormData, name: string): string {
  const value = fields.get(name);
  return typeof value === "string" ? value : "";
}

function CustomerAvatar({ customer }: { customer: CustomerDetail["customer"] }) {
  const source = (customer.name || customer.username || customer.wallet).replace(/^@/, "");
  const initials =
    source
      .split(/\s+/)
      .map((part) => part[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?";
  return (
    <span
      className={cn(
        "grid size-12 shrink-0 place-items-center rounded-xl border border-border text-base font-semibold",
        customerAvatarTone(customer.wallet),
      )}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}

function TabPanel({
  id,
  tab,
  mounted,
  children,
}: {
  id: RecordTab;
  tab: RecordTab;
  mounted: boolean;
  children: ReactNode;
}) {
  return (
    <div
      role="tabpanel"
      id={"crm-panel-" + id}
      aria-labelledby={"crm-tab-" + id}
      tabIndex={0}
      className="grid min-w-0 gap-2.5"
      hidden={tab !== id}
    >
      {mounted ? children : null}
    </div>
  );
}

function AccountActions({ id, data, refresh }: { id: string; data: CustomerDetail; refresh: () => void }) {
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [failure, setFailure] = useState("");
  const [notice, setNotice] = useState("");

  async function run(action: () => Promise<string>) {
    setBusy(true);
    setFailure("");
    setNotice("");
    try {
      setNotice(await action());
      setPending(null);
      refresh();
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "The account action failed.");
    } finally {
      setBusy(false);
    }
  }

  function adjust(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const amount = formText(fields, "amount").trim();
    const negative = amount.startsWith("-");
    const parsed = parseCreditAmount(negative ? amount.slice(1) : amount);
    void run(async () => {
      if (parsed === null || parsed > 1_000_000_000)
        throw new Error("Enter a USD amount up to $1,000 with up to six decimal places.");
      await adjustCustomerBalance({
        account: id,
        delta: negative ? -parsed : parsed,
        reason: formText(fields, "reason"),
      });
      form.reset();
      return "Balance adjustment applied and written to the audit log.";
    });
  }

  function suspend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const suspended = !data.suspended;
    void run(async () => {
      await setAccountSuspended({ account: id, suspended });
      return suspended ? "Inference access suspended." : "Inference access restored.";
    });
  }

  return (
    <section className={panelClass}>
      <h2>Account actions</h2>
      {failure && (
        <p role="alert" className={errorClass}>
          {failure}
        </p>
      )}
      {notice && (
        <p role="status" className={statusClass}>
          {notice}
        </p>
      )}
      <form className={formClass} onSubmit={adjust}>
        <label className={labelClass}>
          Balance adjustment in USD, prefix with - to debit
          <Input name="amount" inputMode="decimal" maxLength={24} placeholder="25.00 or -25.00" required />
        </label>
        <label className={labelClass}>
          Evidence note
          <Textarea
            name="reason"
            rows={2}
            minLength={8}
            maxLength={500}
            required
            placeholder="Ticket, receipt, or incident reference."
          />
        </label>
        <p className={mutedClass}>
          Adjustments take effect immediately and are recorded on the customer timeline and in the admin audit
          log.
        </p>
        <Button type="submit" variant="outline" disabled={busy}>
          Apply audited adjustment
        </Button>
      </form>
      {data.keys.length > 0 && (
        <div className={tableWrapClass}>
          <Table className="w-full">
            <thead>
              <tr>
                <th>API key</th>
                <th>Prefix</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {data.keys.map((key) => (
                <tr key={key.id}>
                  <th scope="row">{key.name}</th>
                  <td>
                    <code>{key.prefix}…</code>
                  </td>
                  <td>{key.revoked ? "Revoked" : "Active"}</td>
                  <td>
                    {!key.revoked && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() => setPending({ kind: "key", id: key.id, name: key.name })}
                      >
                        Revoke
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
      )}
      <div className={actionsClass}>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => setPending({ kind: "suspend" })}
        >
          {data.suspended ? "Restore access" : "Suspend inference"}
        </Button>
        <Button
          type="button"
          variant="destructive"
          disabled={busy}
          onClick={() => setPending({ kind: "sessions" })}
        >
          Reset sessions
        </Button>
      </div>
      {pending?.kind === "suspend" && (
        <form className={calloutClass} onSubmit={suspend}>
          <div className="grid gap-2">
            <h2>{data.suspended ? "Restore inference access?" : "Suspend inference?"}</h2>
            <p className={mutedClass}>
              {data.suspended
                ? "The customer can reserve inference credit again."
                : "New inference reservations are blocked immediately."}
            </p>
            <label className={labelClass}>
              Note for the record
              <Input name="note" maxLength={500} placeholder="Optional context" />
            </label>
          </div>
          <div className={actionsClass}>
            <Button type="submit" variant="destructive" disabled={busy}>
              {data.suspended ? "Restore access" : "Suspend account"}
            </Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => setPending(null)}>
              Cancel
            </Button>
          </div>
        </form>
      )}
      {pending?.kind === "sessions" && (
        <div className={calloutClass}>
          <div className="grid gap-2">
            <h2>Reset sessions?</h2>
            <p className={mutedClass}>The customer is signed out on every device. API keys keep working.</p>
          </div>
          <div className={actionsClass}>
            <Button
              type="button"
              variant="destructive"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await resetCustomerSessions(id);
                  return "All customer sessions were signed out.";
                })
              }
            >
              Reset sessions
            </Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => setPending(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      {pending?.kind === "key" && (
        <div className={calloutClass}>
          <div className="grid gap-2">
            <h2>Revoke {pending.name}?</h2>
            <p className={mutedClass}>Clients using this key lose API access immediately.</p>
          </div>
          <div className={actionsClass}>
            <Button
              type="button"
              variant="destructive"
              disabled={busy}
              onClick={() =>
                void run(async () => {
                  await revokeCustomerKey({ account: id, id: pending.id });
                  return "API key " + pending.name + " revoked.";
                })
              }
            >
              Revoke key
            </Button>
            <Button type="button" variant="outline" disabled={busy} onClick={() => setPending(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}

function FollowUpList({
  rows,
  busy,
  readAt,
  update,
}: {
  rows: Task[];
  busy: boolean;
  readAt: number;
  update: (action: FollowUpAction, id: string) => void;
}) {
  const open = rows.filter((row) => row.doneAt === undefined);
  const done = rows.filter((row) => row.doneAt !== undefined);
  const ordered = [
    ...open.sort((a, b) => (a.dueAt ?? Number.MAX_SAFE_INTEGER) - (b.dueAt ?? Number.MAX_SAFE_INTEGER)),
    ...done,
  ];
  return ordered.length ? (
    <div className="grid min-w-0 gap-2.5">
      {ordered.map((row) => {
        const overdue = row.doneAt === undefined && row.dueAt !== undefined && row.dueAt < readAt;
        return (
          <div
            key={row.id}
            className={cn(
              "flex min-w-0 items-center justify-between gap-3 rounded-lg border border-border bg-card px-3.5 py-3",
              row.doneAt !== undefined && "opacity-60",
            )}
          >
            <span className="grid min-w-0 gap-0.5 break-words">
              <strong>{row.title}</strong>
              <span className={cn(mutedClass, overdue && "text-destructive")}>
                {row.dueAt === undefined ? "No due date" : "Due " + localTime(row.dueAt)}
                {overdue ? " · Overdue" : ""} · {shorten(row.assignee)}
              </span>
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() =>
                update(row.doneAt === undefined ? "complete" : "reopen", row.id)
              }
            >
              {row.doneAt === undefined ? "Done" : "Reopen"}
            </Button>
          </div>
        );
      })}
    </div>
  ) : (
    <p className={mutedClass}>No follow-ups recorded.</p>
  );
}

function CustomerSummary({ data }: { data: CustomerDetail }) {
  return (
    <section
      className={cn(
        panelClass,
        "gap-3.5",
        data.suspended && "border-destructive/50 bg-destructive/5",
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        <CustomerAvatar customer={data.customer} />
        <div className="grid min-w-0 gap-1.5">
          <h2 className="break-words">
            <Identity customer={data.customer} />
          </h2>
          <div className="flex flex-wrap items-center gap-1.5">
            <CopyButton value={data.customer.wallet} label="Copy customer wallet" />
            {data.suspended && <Pill tone="error">Suspended</Pill>}
            {data.flags
              .filter((flag) => flag !== "suspended")
              .map((flag) => (
                <Pill key={flag}>{flag}</Pill>
              ))}
          </div>
        </div>
      </div>
      <dl className={factsClass}>
        <div>
          <dt className="text-xs text-muted-foreground">Credit balance</dt>
          <dd className="break-words">{creditBalance(data.customer.balance)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Total spend</dt>
          <dd className="break-words">{creditBalance(data.stats.totalSpend)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Total deposits</dt>
          <dd className="break-words">{creditBalance(data.stats.totalDeposits)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Requests</dt>
          <dd className="break-words">{data.stats.requestCount.toLocaleString()}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Last active</dt>
          <dd className="break-words">{data.stats.lastActiveAt === undefined ? "—" : localTime(data.stats.lastActiveAt)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Referrals</dt>
          <dd className="break-words">{data.stats.referredCount.toLocaleString()}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Joined</dt>
          <dd className="break-words">{localTime(data.customer.joined)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Role</dt>
          <dd className="break-words">{data.customer.role}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Referral</dt>
          <dd className="break-words">
            {data.inviter?.username
              ? "@" + data.inviter.username
              : data.inviter
                ? shorten(data.inviter.wallet)
                : "Direct"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Workspace setup</dt>
          <dd className="break-words">
            {data.customer.onboarding === "fund"
              ? "Chose to add credits"
              : data.customer.onboarding === "later"
                ? "Explored first"
                : data.customer.onboarding === "pending"
                  ? "In progress"
                  : "—"}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Activation</dt>
          <dd className="break-words">{data.active ? "Paid request completed" : data.funded ? "Funded" : "Signed up"}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Terms</dt>
          <dd className="break-words">
            {data.acceptedTerms && data.acceptedAt
              ? data.acceptedTerms + " · " + localTime(data.acceptedAt)
              : "Awaiting acceptance"}
          </dd>
        </div>
      </dl>
    </section>
  );
}

function CustomerTabBar({
  data,
  tab,
  choose,
}: {
  data: CustomerDetail;
  tab: RecordTab;
  choose: (tab: RecordTab) => void;
}) {
  const tabs = [
    { id: "activity", label: "Activity" },
    { id: "requests", label: "Requests" },
    { id: "billing", label: "Billing" },
    { id: "support", label: "Support", badge: data.tickets.filter((row) => row.state !== "resolved").length },
    { id: "keys", label: "Keys" },
    { id: "notes", label: "Notes & tasks", badge: data.tasks.filter((row) => row.doneAt === undefined).length },
  ] satisfies { id: RecordTab; label: string; badge?: number }[];
  return (
    <div
      className="flex flex-wrap gap-1 rounded-lg border border-border bg-card p-1"
      role="tablist"
      aria-label="Customer record sections"
      onKeyDown={(event) => {
        const { key } = event;
        if (key !== "ArrowLeft" && key !== "ArrowRight" && key !== "Home" && key !== "End") return;
        const current = tabs.findIndex((item) => item.id === tab);
        const last = tabs.length - 1;
        const next = key === "Home" ? 0 : key === "End" ? last : (current + (key === "ArrowRight" ? 1 : last)) % tabs.length;
        const item = tabs[next];
        if (!item) return;
        event.preventDefault();
        choose(item.id);
        event.currentTarget.querySelector<HTMLButtonElement>("#crm-tab-" + item.id)?.focus();
      }}
    >
      {tabs.map((item) => (
        <Button variant="ghost" size="auto"
          key={item.id}
          type="button"
          role="tab"
          id={"crm-tab-" + item.id}
          aria-selected={tab === item.id}
          tabIndex={tab === item.id ? 0 : -1}
          aria-controls={"crm-panel-" + item.id}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm whitespace-nowrap transition-colors",
            tab === item.id
              ? "bg-secondary font-semibold text-foreground"
              : "text-muted-foreground hover:bg-secondary/70 hover:text-foreground",
          )}
          onClick={() => choose(item.id)}
        >
          {item.label}
          {item.badge ? (
            <span className={badgeClass}>{item.badge > 99 ? "99+" : item.badge}</span>
          ) : null}
        </Button>
      ))}
    </div>
  );
}

function ActivityPanel({ data }: { data: CustomerDetail }) {
  return (
    <>
      <CrmSection title="Timeline">
        {data.timeline.length ? (
          <ul className={activityListClass}>
            {data.timeline.map((item) => (
              <li key={item.id} className={activityItemClass}>
                <p className="my-2 break-words whitespace-pre-wrap">
                  <span className="mr-1.5 inline-block rounded-md border border-border px-2 py-0.5 text-xs text-muted-foreground">{item.kind}</span> {item.summary}
                </p>
                <p className={mutedClass}>
                  {localTime(item.time)} · {item.actor.length > 20 ? shorten(item.actor) : item.actor}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className={mutedClass}>No events recorded.</p>
        )}
      </CrmSection>
      <CrmSection title="Account activity">
        {data.activity.length ? (
          <ul className={activityListClass}>
            {data.activity.map((item) => (
              <li key={item.id} className={activityItemClass}>
                <p className="my-2 break-words whitespace-pre-wrap">{item.note}</p>
                <p className={mutedClass}>
                  {localTime(item.time)} · {shorten(item.actor)}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className={mutedClass}>No admin activity recorded.</p>
        )}
      </CrmSection>
      <CrmSection title="Referred accounts" open={false}>
        <p className={mutedClass}>No referred accounts.</p>
      </CrmSection>
    </>
  );
}

function RequestsPanel({ data }: { data: CustomerDetail }) {
  return (
    <CrmSection title="Recent requests">
      <dl className={factsClass}>
        <div>
          <dt className="text-xs text-muted-foreground">Requests</dt>
          <dd className="break-words">{data.stats.requestCount.toLocaleString()}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Total spend</dt>
          <dd className="break-words">{creditBalance(data.stats.totalSpend)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Last active</dt>
          <dd className="break-words">
            {data.stats.lastActiveAt === undefined ? "—" : localTime(data.stats.lastActiveAt)}
          </dd>
        </div>
      </dl>
      <TraceList rows={data.traces} compact />
    </CrmSection>
  );
}

function BillingPanel({ data }: { data: CustomerDetail }) {
  return (
    <>
      <CrmSection title="Balance">
        <dl className={factsClass}>
          <div>
            <dt className="text-xs text-muted-foreground">Credit balance</dt>
            <dd className="break-words">{creditBalance(data.customer.balance)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Total deposits</dt>
            <dd className="break-words">{creditBalance(data.stats.totalDeposits)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Total spend</dt>
            <dd className="break-words">{creditBalance(data.stats.totalSpend)}</dd>
          </div>
        </dl>
      </CrmSection>
      <CrmSection title="Recent payments">
        {data.deposits.length ? (
          <div className={tableWrapClass}>
            <Table className="w-full">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Network</th>
                  <th>Amount</th>
                  <th>Receipt</th>
                </tr>
              </thead>
              <tbody>
                {data.deposits.map((item) => (
                  <tr key={item.id}>
                    <td>{localTime(item.time)}</td>
                    <td>{item.cluster}</td>
                    <td>{creditBalance(item.amount)}</td>
                    <td>
                      {item.signature && item.cluster === "mainnet" ? (
                        <a
                          className="text-primary underline-offset-4 hover:underline"
                          href={
                            "https://explorer.solana.com/tx/" + encodeURIComponent(item.signature)
                          }
                        >
                          Finalized ↗
                        </a>
                      ) : item.signature ? (
                        "Finalized"
                      ) : (
                        <CopyButton value={item.reference} label="Copy pending reference" />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        ) : (
          <p className={mutedClass}>No payment drafts.</p>
        )}
      </CrmSection>
      <CrmSection title="Balance adjustments" open={data.adjustments.length > 0}>
        {data.adjustments.length ? (
          <ul className={activityListClass}>
            {data.adjustments.map((item) => (
              <li key={item.id} className={activityItemClass}>
                <p className="my-2 break-words whitespace-pre-wrap">
                  {(item.delta < 0 ? "-" : "+") + creditBalance(Math.abs(item.delta))} →{" "}
                  {creditBalance(item.balanceAfter)}
                </p>
                <p className={mutedClass}>
                  {localTime(item.time)} · {shorten(item.adminWallet)} · {item.reason}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className={mutedClass}>No balance adjustments.</p>
        )}
      </CrmSection>
    </>
  );
}

function KeysPanel({ data }: { data: CustomerDetail }) {
  return (
    <CrmSection title="API keys" open={data.keys.length > 0}>
      {data.keys.length ? (
        <div className={tableWrapClass}>
          <Table className="w-full">
            <thead>
              <tr>
                <th>Name</th>
                <th>Prefix</th>
                <th>Last used</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {data.keys.map((row) => (
                <tr key={row.id}>
                  <td>{row.name}</td>
                  <td>
                    <code>{row.prefix}…</code>
                  </td>
                  <td>{row.lastUsed === undefined ? "—" : localTime(row.lastUsed)}</td>
                  <td>{row.revoked ? "Revoked" : "Active"}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
      ) : (
        <p className={mutedClass}>No API keys.</p>
      )}
    </CrmSection>
  );
}

function NotesPanel({
  data,
  busy,
  readAt,
  flags,
  flagOptions,
  noteError,
  taskError,
  flagError,
  flagDraft,
  setFlagDraft,
  addNote,
  addTask,
  updateTask,
  flagAccount,
  unflagAccount,
}: {
  data: CustomerDetail;
  busy: boolean;
  readAt: number;
  flags: string[] | undefined;
  flagOptions: { data?: string[] } | undefined;
  noteError: string;
  taskError: string;
  flagError: string;
  flagDraft: string;
  setFlagDraft: (flag: string) => void;
  addNote: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  addTask: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  updateTask: (action: FollowUpAction, task: string) => Promise<void>;
  flagAccount: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  unflagAccount: (flag: string) => Promise<void>;
}) {
  return (
    <>
      <CrmSection title="Notes">
        <form className={formClass} onSubmit={(event) => void addNote(event)}>
          <label className={labelClass}>
            Internal note
            <Textarea
              name="note"
              rows={2}
              maxLength={2000}
              required
              placeholder="Add support context or a follow-up."
            />
          </label>
          <Button type="submit" variant="outline" disabled={busy}>
            {busy ? "Saving…" : "Add note"}
          </Button>
          {noteError && (
            <p role="alert" className={errorClass}>
              {noteError}
            </p>
          )}
        </form>
      </CrmSection>
      <CrmSection title="Follow-ups">
        <form className={formClass} onSubmit={(event) => void addTask(event)}>
          <label className={labelClass}>
            Follow-up
            <Input
              name="title"
              type="text"
              maxLength={160}
              required
              placeholder="Check in with the customer."
            />
          </label>
          <label className={labelClass}>
            Due date
            <Input name="due" type="date" />
          </label>
          <Button type="submit" variant="outline" disabled={busy}>
            {busy ? "Saving…" : "Add follow-up"}
          </Button>
          {taskError && (
            <p role="alert" className={errorClass}>
              {taskError}
            </p>
          )}
        </form>
        <FollowUpList
          rows={data.tasks}
          busy={busy}
          readAt={readAt}
          update={(action, task) => void updateTask(action, task)}
        />
      </CrmSection>
      <CrmSection title="Tags">
        <div className="flex flex-wrap gap-1.5">
          {flags?.length ? (
            flags.map((flag) => (
              <span
                key={flag}
                className="inline-flex items-center gap-1.5 rounded-md border border-border px-2 py-1 text-sm"
              >
                {flag}
                <Button variant="ghost" size="auto"
                  type="button"
                  className="text-muted-foreground transition-colors hover:text-foreground disabled:opacity-50"
                  aria-label={"Remove flag " + flag}
                  disabled={busy}
                  onClick={() => void unflagAccount(flag)}
                >
                  ×
                </Button>
              </span>
            ))
          ) : (
            <p className={mutedClass}>{flags ? "No flags yet." : "Loading flags…"}</p>
          )}
        </div>
        <form className={actionsClass} onSubmit={(event) => void flagAccount(event)}>
          <div className="w-44">
            <Input
              type="text"
              list="crm-flag-list"
              value={flagDraft}
              onChange={(event) => setFlagDraft(event.target.value)}
              maxLength={24}
              required
              placeholder="flag-name"
              aria-label="New flag"
            />
          </div>
          <datalist id="crm-flag-list">
            {(flagOptions?.data ?? []).map((flag) => (
              <option key={flag} value={flag} />
            ))}
          </datalist>
          <Button type="submit" variant="outline" disabled={busy}>
            Add flag
          </Button>
        </form>
        {flagError && (
          <p role="alert" className={errorClass}>
            {flagError}
          </p>
        )}
      </CrmSection>
    </>
  );
}
export function CustomerWorkspace({
  id,
  onBack,
}: {
  id: string;
  onBack: () => void;
}) {
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [noteError, setNoteError] = useState("");
  const [taskError, setTaskError] = useState("");
  const [flagDraft, setFlagDraft] = useState("");
  const [flagError, setFlagError] = useState("");
  const [tab, setTab] = useState<RecordTab>("activity");
  const [visited, setVisited] = useState<Partial<Record<RecordTab, boolean>>>({ activity: true });
  const [prevId, setPrevId] = useState(id);
  const state = useAdminRead(readCustomer, id, revision);
  const flagState = useAdminRead(readCustomerFlags, id, revision);
  const flagOptions = useAdminRead(readFlags, undefined, revision);
  const data = state?.data;
  const flags = flagState?.data;
  const refresh = () => setRevision((value) => value + 1);

  if (prevId !== id) {
    setPrevId(id);
    setTab("activity");
    setVisited({ activity: true });
  }

  function choose(next: RecordTab) {
    setTab(next);
    setVisited((seen) => (seen[next] ? seen : { ...seen, [next]: true }));
  }

  async function addNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setNoteError("");
    try {
      await addCustomerNote({ account: id, note: formText(new FormData(form), "note") });
      form.reset();
      refresh();
    } catch (error) {
      setNoteError(error instanceof Error ? error.message : "Could not save your note.");
    } finally {
      setBusy(false);
    }
  }

  async function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const due = formText(fields, "due");
    setBusy(true);
    setTaskError("");
    try {
      await createFollowUp({
        account: id,
        title: formText(fields, "title"),
        ...(due ? { dueAt: new Date(due + "T23:59:59").getTime() } : {}),
      });
      form.reset();
      refresh();
    } catch (error) {
      setTaskError(error instanceof Error ? error.message : "Could not save the follow-up.");
    } finally {
      setBusy(false);
    }
  }

  async function flagAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const flag = flagDraft.trim();
    if (!flag) return;
    setBusy(true);
    setFlagError("");
    try {
      await setCustomerFlag({ account: id, flag, set: true });
      setFlagDraft("");
      refresh();
    } catch (error) {
      setFlagError(error instanceof Error ? error.message : "Could not add the flag.");
    } finally {
      setBusy(false);
    }
  }

  async function updateTask(action: FollowUpAction, task: string) {
    setBusy(true);
    setTaskError("");
    try {
      await updateFollowUp(task, action);
      refresh();
    } catch (error) {
      setTaskError(error instanceof Error ? error.message : "Could not update the follow-up.");
    } finally {
      setBusy(false);
    }
  }

  async function unflagAccount(flag: string) {
    setBusy(true);
    setFlagError("");
    try {
      await setCustomerFlag({ account: id, flag, set: false });
      refresh();
    } catch (error) {
      setFlagError(error instanceof Error ? error.message : "Could not remove the flag.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="grid min-w-0 gap-4" aria-label="Customer workspace">
      <div className="flex justify-start">
        <Button type="button" variant="outline" size="sm" onClick={() => onBack()}>
          <ArrowLeft size={15} /> Back to results
        </Button>
      </div>
      {state?.error ? (
        <p className={errorClass} role="alert">
          {state.error}
        </p>
      ) : !data ? (
        state ? (
          <p role="status" className={mutedClass}>
            Account unavailable.
          </p>
        ) : (
          <Skeleton rows={7} />
        )
      ) : (
        <>
          <CustomerSummary data={data} />
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(17rem,21rem)_minmax(0,1fr)]">
            <aside className="grid min-w-0 gap-3 lg:sticky lg:top-3">
              <AccountActions id={id} data={data} refresh={refresh} />
            </aside>
            <div className="grid min-w-0 content-start gap-3">
              <CustomerTabBar data={data} tab={tab} choose={choose} />
              <TabPanel id="activity" tab={tab} mounted={visited.activity === true}>
                <ActivityPanel data={data} />
              </TabPanel>
              <TabPanel id="requests" tab={tab} mounted={visited.requests === true}>
                <RequestsPanel data={data} />
              </TabPanel>
              <TabPanel id="billing" tab={tab} mounted={visited.billing === true}>
                <BillingPanel data={data} />
              </TabPanel>
              <TabPanel id="support" tab={tab} mounted={visited.support === true}>
                <CrmSection title="Support history">
                  <TicketList rows={data.tickets} onRefresh={refresh} />
                </CrmSection>
              </TabPanel>
              <TabPanel id="keys" tab={tab} mounted={visited.keys === true}>
                <KeysPanel data={data} />
              </TabPanel>
              <TabPanel id="notes" tab={tab} mounted={visited.notes === true}>
                <NotesPanel
                  data={data}
                  busy={busy}
                  readAt={state?.readAt ?? 0}
                  flags={flags}
                  flagOptions={flagOptions}
                  noteError={noteError}
                  taskError={taskError}
                  flagError={flagError}
                  flagDraft={flagDraft}
                  setFlagDraft={setFlagDraft}
                  addNote={addNote}
                  addTask={addTask}
                  updateTask={updateTask}
                  flagAccount={flagAccount}
                  unflagAccount={unflagAccount}
                />
              </TabPanel>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
