// spec/app/support.md, "Story: Converse on a request"; spec/app/support.md, "Story: Assign ownership"
import { Button, Checkbox, Input, Textarea, cn } from "@repo/ui";
import { useState, type FormEvent } from "react";
import { ArrowLeft, ChevronDown, Search } from "lucide-react";
import { shorten } from "../lib/models.ts";
import { request, type OperatorOption, type Thread, type Ticket } from "../wallet.tsx";
import { CopyButton } from "../shared.tsx";
import { SearchField } from "../../../../search.tsx";
import { EmptyState, Pill, Skeleton, Toolbar, usePolling } from "./ui.tsx";
import {
  Identity,
  localTime,
  ticketStates,
  useCrm,
  type CrmPage,
} from "./shared.tsx";

type SupportPage = Omit<CrmPage, "page"> & { page: Ticket[] };
type BulkOperation = "claim" | "unassign" | "resolve";

function ticketUpdate(id: Ticket["id"], form: FormData) {
  const state = form.get("state");
  const selection = form.get("assignment") ?? "keep";
  if (state !== "open" && state !== "in_progress" && state !== "resolved") {
    throw new Error("Choose a request status.");
  }
  if (selection === "keep" || selection === "claim" || selection === "unassign") {
    return { id, state, assignment: selection };
  }
  if (typeof selection === "string" && selection.startsWith("assign:") && selection.length > 7) {
    return { id, state, assignment: "assign", assignTo: selection.slice(7) };
  }
  throw new Error("Choose a request assignment.");
}

function relTime(time: number) {
  const elapsed = Date.now() - time;
  if (elapsed < 60_000) return "now";
  const minutes = Math.floor(elapsed / 60_000);
  if (minutes < 60) return minutes + "m";
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours + "h";
  const days = Math.floor(hours / 24);
  if (days < 7) return days + "d";
  return new Date(time).toLocaleDateString();
}

function stateTone(state: Ticket["state"]) {
  return state === "resolved" ? "ok" : state === "in_progress" ? "info" : "warn";
}

function ThreadBody({
  id,
  thread,
  showMessage,
  refresh,
}: {
  id: string;
  thread: Thread;
  showMessage?: boolean;
  refresh: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    setFailure("");
    try {
      const body = fields.get("body");
      if (typeof body !== "string") throw new Error("Enter a reply.");
      const visibility = fields.get("visibility") === "internal" ? "internal" : "public";
      await request("admin-reply", { id, body, visibility });
      form.reset();
      refresh();
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Could not send the reply.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {showMessage && <p className="my-2 break-words whitespace-pre-wrap text-sm">{thread.message}</p>}
      {thread.replies.length ? (
        <ul className="list-none divide-y divide-border">
          {[...thread.replies].reverse().map((item) => (
            <li className="py-2" key={item.id}>
              <p className="my-2 break-words whitespace-pre-wrap text-sm">{item.body}</p>
              <p className="text-sm text-muted-foreground">
                <Pill tone={item.visibility === "public" ? "info" : "muted"}>
                  {item.visibility === "public" ? "Public" : "Internal"}
                </Pill>{" "}
                {item.author === "Unavailable" ? item.author : shorten(item.author)} · {localTime(item.time)}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No replies yet.</p>
      )}
      <form className="grid justify-items-start gap-3" onSubmit={(event) => void send(event)}>
        <label className="grid w-full gap-1">
          Reply
          <Textarea
            name="body"
            rows={3}
            maxLength={4000}
            required
            placeholder="Reply to the customer, or keep the note internal."
          />
        </label>
        <div className="flex flex-wrap items-end gap-2" role="radiogroup" aria-label="Reply visibility">
          <label className="inline-flex items-center gap-2">
            <Input type="radio" name="visibility" value="public" className="size-4" defaultChecked /> Public reply
          </label>
          <label className="inline-flex items-center gap-2">
            <Input type="radio" name="visibility" value="internal" className="size-4" /> Internal note
          </label>
        </div>
        <Button type="submit" variant="outline" disabled={busy}>
          {busy ? "Sending…" : "Send reply"}
        </Button>
        {failure && (
          <p role="alert" className="text-sm text-destructive">
            {failure}
          </p>
        )}
      </form>
    </>
  );
}

function TicketThread({ id, refresh }: { id: string; refresh: () => void }) {
  const [revision, setRevision] = useState(0);
  const state = useCrm<Thread | null>("admin-crm?view=support-thread&id=" + encodeURIComponent(id), revision);
  const reload = () => setRevision((value) => value + 1);

  return (
    <div className="grid gap-3">
      {state?.error ? (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      ) : state?.data === undefined ? (
        <p role="status" className="text-sm text-muted-foreground">
          Loading conversation…
        </p>
      ) : state.data === null ? (
        <p className="text-sm text-muted-foreground">Support request unavailable.</p>
      ) : (
        <ThreadBody
          id={id}
          thread={state.data}
          refresh={() => {
            reload();
            refresh();
          }}
        />
      )}
    </div>
  );
}

function AssignmentOptions({ assignable }: { assignable: OperatorOption[] }) {
  return (
    <>
      <option value="keep">Keep assignment</option>
      <option value="claim">Assign to me</option>
      <option value="unassign">Unassign</option>
      {assignable.map((operator) => (
        <option key={operator.id} value={"assign:" + operator.id}>
          Assign to {operator.name || shorten(operator.wallet)}
          {operator.name ? " · " + shorten(operator.wallet) : ""}
        </option>
      ))}
    </>
  );
}

function ThreadPane({
  id,
  open,
  back,
  refresh,
}: {
  id: string;
  open?: (account: string) => void;
  back: () => void;
  refresh: () => void;
}) {
  const [revision, setRevision] = useState(0);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState("");
  const state = useCrm<Thread | null>("admin-crm?view=support-thread&id=" + encodeURIComponent(id), revision);
  const directory = useCrm<OperatorOption[]>("admin-crm?view=operator-list", 0);
  const assignable = directory?.data ?? [];
  const reload = () => setRevision((value) => value + 1);
  const thread = state?.data;

  async function update(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setSaving(true);
    setFailure("");
    try {
      await request("admin-ticket", ticketUpdate(id, fields));
      reload();
      refresh();
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Could not update the support request.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid min-w-0 gap-3" role="region" aria-label="Support conversation">
      <div>
        <Button type="button" variant="outline" size="sm" className="lg:hidden" onClick={back}>
          <ArrowLeft size={15} /> Queue
        </Button>
      </div>
      {state?.error ? (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      ) : state?.data === undefined ? (
        <Skeleton rows={5} />
      ) : thread === null || thread === undefined ? (
        <EmptyState title="Request unavailable" hint="This support request could not be found." />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <div className="grid min-w-0 flex-1 gap-1 break-words">
              <strong>{thread.topic}</strong>
              <span className="text-sm text-muted-foreground">
                {thread.customer.wallet ? <Identity customer={thread.customer} /> : thread.email}
              </span>
            </div>
            <Pill tone={stateTone(thread.state)}>{ticketStates[thread.state]}</Pill>
          </div>
          <p className="text-sm text-muted-foreground">
            {thread.email} · opened {localTime(thread.opened)} · waiting{" "}
            {relTime(thread.updated ?? thread.opened)} ·{" "}
            {thread.assignedWallet ? "assigned to " + shorten(thread.assignedWallet) : "unassigned"}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {thread.customer.wallet && <CopyButton value={thread.customer.wallet} label="Copy wallet" />}
            {open && (
              <Button type="button" variant="outline" size="sm" onClick={() => open(thread.account)}>
                Open customer
              </Button>
            )}
          </div>
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(event) => void update(event)}
            key={thread.updated ?? thread.opened}
          >
            <label className="grid gap-1">
              Status
              <select className="h-9 rounded-md border border-input bg-background px-2 text-sm" name="state" aria-label="Status" defaultValue={thread.state}>
                {Object.entries(ticketStates).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1">
              Assignment
              <select className="h-9 rounded-md border border-input bg-background px-2 text-sm" name="assignment" aria-label="Assignment" defaultValue="keep">
                <AssignmentOptions assignable={assignable} />
              </select>
            </label>
            <Button type="submit" variant="outline" disabled={saving}>
              {saving ? "Saving…" : "Save request"}
            </Button>
          </form>
          {failure && (
            <p role="alert" className="text-sm text-destructive">
              {failure}
            </p>
          )}
          <ThreadBody
            id={id}
            thread={thread}
            showMessage
            refresh={() => {
              reload();
              refresh();
            }}
          />
        </>
      )}
    </div>
  );
}

const hour = 3_600_000;

function waitingTone(row: Ticket) {
  if (row.state === "resolved") return "text-muted-foreground";
  const waiting = Date.now() - (row.updated ?? row.opened);
  if (waiting > 72 * hour) return "text-destructive";
  if (waiting > 24 * hour) return "text-warn";
  return "text-muted-foreground";
}

function TicketRow({
  row,
  active,
  checked,
  onCheck,
  onOpen,
}: {
  row: Ticket;
  active: boolean;
  checked: boolean;
  onCheck: (checked: boolean) => void;
  onOpen: () => void;
}) {
  return (
    <div className={cn("flex min-w-0 items-start gap-2 rounded-lg border bg-card px-3 py-2 transition-colors", active ? "border-primary" : "border-border hover:border-primary/50")}>
      <Checkbox
        aria-label="Select request"
        checked={checked}
        className="mt-1"
        onCheckedChange={(value) => onCheck(value === true)}
      />
      <Button variant="ghost" className="grid h-auto min-w-0 flex-1 justify-stretch justify-items-stretch gap-1 p-0 text-left whitespace-normal hover:bg-transparent" aria-expanded={active} onClick={onOpen}>
        <span className="flex min-w-0 items-center justify-between gap-2">
          <strong className="min-w-0 truncate">{row.topic}</strong>
          <span className="flex shrink-0 items-center gap-1">
            {row.replyCount > 0 && <Pill>{row.replyCount}</Pill>}
            <Pill tone={stateTone(row.state)}>{ticketStates[row.state]}</Pill>
            <span className={cn("text-sm", waitingTone(row))}>{relTime(row.updated ?? row.opened)}</span>
          </span>
        </span>
        {row.message && <span className="break-words text-sm text-muted-foreground">{row.message}</span>}
        <span className="text-sm text-muted-foreground">
          {row.email}
          {row.assignedWallet ? " · " + shorten(row.assignedWallet) : " · unassigned"}
        </span>
      </Button>
    </div>
  );
}

function BulkBar({
  selected,
  setSelected,
  busy,
  error,
  apply,
}: {
  selected: Ticket["id"][];
  setSelected: (ids: Ticket["id"][]) => void;
  busy: boolean;
  error: string;
  apply: (op: BulkOperation) => Promise<void>;
}) {
  return (
    <div className="flex flex-wrap items-end gap-2" role="group" aria-label="Bulk actions">
      <Pill>{selected.length} selected</Pill>
      <Button
        type="button"
        variant="outline" size="sm"
        disabled={busy}
        onClick={() => void apply("claim")}
      >
        Assign to me
      </Button>
      <Button
        type="button"
        variant="outline" size="sm"
        disabled={busy}
        onClick={() => void apply("resolve")}
      >
        Resolve
      </Button>
      <Button
        type="button"
        variant="outline" size="sm"
        disabled={busy}
        onClick={() => void apply("unassign")}
      >
        Unassign
      </Button>
      <Button type="button" variant="outline" size="sm" onClick={() => setSelected([])}>
        Clear
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function SupportInbox({ open }: { open?: (account: string) => void }) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [trail, setTrail] = useState<string[]>([]);
  const [revision, setRevision] = useState(0);
  const [active, setActive] = useState("");
  const [selected, setSelected] = useState<Ticket["id"][]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkError, setBulkError] = useState("");
  const [notice, setNotice] = useState("");
  const cursor = trail.at(-1);
  const params = new URLSearchParams({
    view: "support",
    filter,
    search,
    ...(cursor ? { cursor } : {}),
  }).toString();
  const autoRevision = usePolling(30_000);
  const state = useCrm<SupportPage>("admin-crm?" + params, revision + autoRevision);
  const page = state?.data;
  const refresh = () => setRevision((value) => value + 1);

  async function apply(op: BulkOperation) {
    if (!selected.length) return;
    setBulkBusy(true);
    setBulkError("");
    setNotice("");
    try {
      const result = await request<{ applied: number; skipped: number }>("admin-ticket-bulk", {
        ids: selected,
        op,
      });
      setSelected([]);
      setNotice(
        op +
          " applied to " +
          result.applied +
          (result.applied === 1 ? " request" : " requests") +
          (result.skipped ? " · " + result.skipped + " skipped" : "") +
          ".",
      );
      refresh();
    } catch (error) {
      setBulkError(error instanceof Error ? error.message : "Could not update the selected requests.");
    } finally {
      setBulkBusy(false);
    }
  }

  const rows = page?.page ?? [];
  return (
    <section className="grid gap-4 rounded-lg border border-border bg-card p-4" aria-labelledby="crm-heading">
      <h2 id="crm-heading">Support inbox</h2>
      <Toolbar>
        <form
          className="flex flex-1 flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const text = new FormData(event.currentTarget).get("search");
            setSearch(typeof text === "string" ? text.trim() : "");
            setTrail([]);
          }}
        >
          <SearchField
            name="search"
            maxLength={80}
            aria-label="Search support requests"
            placeholder="Topic, email, or message"
          />
          <Button type="submit" variant="outline">
            <Search size={16} /> Search
          </Button>
        </form>
        <select
          className="h-9 rounded-md border border-input bg-background px-2 text-sm"
          aria-label="Support status"
          value={filter}
          onChange={(event) => {
            setFilter(event.target.value);
            setTrail([]);
          }}
        >
          <option value="all">All statuses</option>
          {Object.entries(ticketStates).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <Button type="button" variant="outline" size="sm" onClick={refresh}>
          Refresh
        </Button>
      </Toolbar>
      {notice && (
        <p role="status" className="text-sm font-medium text-foreground">
          {notice}
        </p>
      )}
      {selected.length > 0 && (
        <BulkBar
          selected={selected}
          setSelected={setSelected}
          busy={bulkBusy}
          error={bulkError}
          apply={apply}
        />
      )}
      {state?.error ? (
        <p className="text-sm text-destructive" role="alert">
          {state.error}
        </p>
      ) : !page ? (
        <Skeleton rows={6} />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-3">
          <div className={cn("max-h-144 min-w-0 content-start gap-2 overflow-y-auto", active ? "hidden lg:grid" : "grid")}>
            {rows.length ? (
              <>
                <label className="flex items-center gap-2 px-1">
                  <Checkbox
                    aria-label="Select all requests on this page"
                    checked={rows.every((row) => selected.includes(row.id))}
                    onCheckedChange={(value) => {
                      const ids = rows.map((row) => row.id);
                      setSelected(
                        value === true
                          ? [...new Set([...selected, ...ids])]
                          : selected.filter((id) => !ids.includes(id)),
                      );
                    }}
                  />
                  <span className="text-sm text-muted-foreground">
                    {rows.length} request{rows.length === 1 ? "" : "s"}
                  </span>
                </label>
                {rows.map((row) => (
                  <TicketRow
                    key={row.id}
                    row={row}
                    active={row.id === active}
                    checked={selected.includes(row.id)}
                    onCheck={(checked) =>
                      setSelected(checked ? [...selected, row.id] : selected.filter((id) => id !== row.id))
                    }
                    onOpen={() => setActive(row.id)}
                  />
                ))}
                {(trail.length > 0 || !page.isDone) && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline" size="sm"
                      disabled={!trail.length}
                      onClick={() => setTrail(trail.slice(0, -1))}
                    >
                      Previous page
                    </Button>
                    <Button
                      type="button"
                      variant="outline" size="sm"
                      disabled={page.isDone}
                      onClick={() => {
                        if (page) setTrail([...trail, page.continueCursor]);
                      }}
                    >
                      Next page
                    </Button>
                  </div>
                )}
              </>
            ) : (
              <EmptyState title="Queue is clear" hint="No support requests match this view." />
            )}
          </div>
          <div className={cn("min-w-0 content-start gap-3 lg:col-span-2", active ? "grid" : "hidden lg:grid")}>
            {active ? (
              <ThreadPane key={active} id={active} open={open} back={() => setActive("")} refresh={refresh} />
            ) : (
              <EmptyState
                title="Select a request"
                hint="Pick a request from the queue to read the conversation and reply."
              />
            )}
          </div>
        </div>
      )}
    </section>
  );
}

export function TicketList({
  rows,
  open,
  refresh,
}: {
  rows: Ticket[];
  open?: (id: string) => void;
  refresh: () => void;
}) {
  const [saving, setSaving] = useState("");
  const [notice, setNotice] = useState("");
  const [failure, setFailure] = useState("");
  const directory = useCrm<OperatorOption[]>("admin-crm?view=operator-list", 0);
  const assignable = directory?.data ?? [];
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  async function update(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setSaving(id);
    setFailure("");
    setNotice("");
    try {
      await request("admin-ticket", ticketUpdate(id, fields));
      setNotice("Support request updated.");
      refresh();
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Could not update the support request.");
    } finally {
      setSaving("");
    }
  }

  return (
    <>
      {failure && (
        <p role="alert" className="text-sm text-destructive">
          {failure}
        </p>
      )}
      {notice && (
        <p role="status" className="text-sm font-medium text-foreground">
          {notice}
        </p>
      )}
      {rows.length ? (
        <div className="grid min-w-0 gap-3">
          {rows.map((row) => (
            <details
              key={row.id}
              className="group rounded-lg border border-border bg-card p-3"
              onToggle={(event) => {
                if (event.currentTarget.open && !expanded[row.id])
                  setExpanded((current) => ({ ...current, [row.id]: true }));
              }}
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
                <span className="grid min-w-0 gap-1">
                  <strong>{row.topic}</strong>
                  <span className="text-sm text-muted-foreground">
                    {localTime(row.opened)} · {row.email}
                    {row.replyCount
                      ? " · " + row.replyCount + (row.replyCount === 1 ? " reply" : " replies")
                      : ""}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <Pill tone={stateTone(row.state)}>{ticketStates[row.state]}</Pill>
                  <ChevronDown aria-hidden="true" size={16} className="text-muted-foreground group-open:rotate-180" />
                </span>
              </summary>
              <p className="my-2 break-words whitespace-pre-wrap text-sm">{row.message}</p>
              {expanded[row.id] && <TicketThread id={row.id} refresh={refresh} />}
              <p className="text-sm text-muted-foreground">
                {row.assignedWallet ? "Assigned to " + shorten(row.assignedWallet) : "Unassigned"}
              </p>
              <form
                className="flex flex-wrap items-end gap-2"
                onSubmit={(event) => void update(event, row.id)}
                key={row.updated ?? row.opened}
              >
                <label className="grid gap-1">
                  Status
                  <select className="h-9 rounded-md border border-input bg-background px-2 text-sm" name="state" aria-label="Status" defaultValue={row.state}>
                    {Object.entries(ticketStates).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1">
                  Assignment
                  <select className="h-9 rounded-md border border-input bg-background px-2 text-sm" name="assignment" aria-label="Assignment" defaultValue="keep">
                    <AssignmentOptions assignable={assignable} />
                  </select>
                </label>
                <Button type="submit" variant="outline" disabled={Boolean(saving)}>
                  {saving === row.id ? "Saving…" : "Save request"}
                </Button>
                {open && (
                  <Button type="button" variant="outline" onClick={() => open(row.account)}>
                    Open customer
                  </Button>
                )}
              </form>
            </details>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No support requests match this view.</p>
      )}
    </>
  );
}
