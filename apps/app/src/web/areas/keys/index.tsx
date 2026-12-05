// spec/app/keys.md, "Story: Issue a key"
import { CopyButton } from "../../../components/CopyButton.tsx";
import { ArrowUpRight, KeyRound, Plus } from "lucide-react";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Table, Alert, Button, EmptyState, Input, Label, cn } from "@repo/ui";
import type { Page } from "../../../../gen/app__nav.ts";
import type { Key } from "../../../../gen/app__keys.ts";
import { reconnectMachine, useRemote } from "../../remote.ts";
import { ConsoleFrame } from "../console/frame.tsx";
import { useSession } from "../../session.ts";
import { KeyScopeFields, WorkspaceHeading, creditBalance, date, day, parseCreditAmount } from "../console/bits.tsx";

const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-";
const panelClass = "rounded-lg border border-border bg-card p-4";
const actionRowClass = "flex flex-wrap items-center justify-end gap-2.5";
const captionClass = "text-sm text-muted-foreground";
const metaClass = "text-xs text-muted-foreground";
const headingClass = "text-base leading-6 font-medium outline-none";
const fieldGroupClass = "grid min-w-0 gap-2";
const tableHeadClass = "px-3 py-2.5 text-left font-medium whitespace-nowrap";
const tableCellClass = "px-3 py-2.5 align-middle whitespace-nowrap max-[921px]:min-w-0 max-[921px]:border-0 max-[921px]:p-0 max-[921px]:whitespace-normal max-[921px]:wrap-anywhere";
const tableLabelClass = cn(tableCellClass, "max-[921px]:grid max-[921px]:content-start max-[921px]:justify-items-start max-[921px]:gap-1 max-[921px]:before:text-xs max-[921px]:before:text-muted-foreground max-[921px]:before:content-[attr(data-label)]");
const copyButtonClass = "inline-flex h-8 items-center justify-center gap-2 rounded-md border border-input bg-background px-3 text-sm font-medium text-foreground transition-colors hover:bg-accent hover:text-accent-foreground";

function secret() {
  const bytes = crypto.getRandomValues(new Uint8Array(43));
  return "sonnely_live_" + Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

async function sha256(text: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function capField(value: FormDataEntryValue | null) {
  const text = (typeof value === "string" ? value : "").trim();
  if (!text) return 0;
  const parsed = parseCreditAmount(text);
  return parsed === null ? -1 : parsed;
}

function formFields(form: HTMLFormElement) {
  const fields = new FormData(form);
  const expires = fields.get("expires");
  const name = fields.get("name");
  return {
    name: typeof name === "string" ? name.trim() : "",
    scopes: fields.getAll("scopes").filter((value): value is string => typeof value === "string"),
    cap: capField(fields.get("cap")),
    dailyCap: capField(fields.get("daily")),
    expiresAt: typeof expires === "string" && expires ? Date.parse(expires + "T23:59:59Z") : 0,
  };
}

function focusHeading(node: HTMLHeadingElement | null) {
  node?.focus();
}

function CapFields({ editing, now }: { editing?: Key; now: number }) {
  return (
    <>
      <div className={fieldGroupClass}>
        <Label htmlFor="key-daily-cap">Daily cap (USD)</Label>
        <Input id="key-daily-cap" name="daily" type="number" min="0.01" step="0.01" placeholder="Optional" defaultValue={editing && editing.dailyCap !== 0 ? editing.dailyCap / 1_000_000 : ""} />
      </div>
      <div className={fieldGroupClass}>
        <Label htmlFor="key-lifetime-cap">Lifetime cap (USD)</Label>
        <Input id="key-lifetime-cap" name="cap" type="number" min="0.01" step="0.01" placeholder="Optional" defaultValue={editing && editing.cap !== 0 ? editing.cap / 1_000_000 : ""} />
      </div>
      <div className={fieldGroupClass}>
        <Label htmlFor="key-expires">Expires (UTC)</Label>
        <Input id="key-expires" name="expires" type="date" min={day(now)} defaultValue={editing && editing.expiresAt !== 0 ? day(editing.expiresAt) : ""} />
      </div>
    </>
  );
}

function keyStatus(item: Key, now: number) {
  if (item.status === "Revoked") return "Revoked";
  return item.expiresAt !== 0 && item.expiresAt < now ? "Expired" : "Active";
}

function StatusPill({ status }: { status: string }) {
  const active = status === "Active";
  return (
    <span className={cn(
      "inline-flex w-max items-center rounded-full border px-2.5 py-1 font-mono text-xs",
      active ? "border-ok/40 bg-ok/10 text-ok" : "border-border bg-secondary text-secondary-foreground",
    )}>
      {status}
    </span>
  );
}

function KeysTable({
  rows,
  now,
  busy,
  onEdit,
  onRevoke,
}: {
  rows: readonly Key[];
  now: number;
  busy: boolean;
  onEdit: (item: Key, control: HTMLButtonElement) => void;
  onRevoke: (item: Key, control: HTMLButtonElement) => void;
}) {
  return (
    <div data-keys-table="" className="overflow-x-auto max-[921px]:overflow-visible">
      <Table className="w-full border-collapse text-sm max-[921px]:block" aria-label="Workspace API keys">
        <thead className="bg-secondary text-secondary-foreground max-[921px]:sr-only">
          <tr>
            {["Name", "Key", "Status", "Last used", "Created", "Daily / total", "Actions"].map((label) => (
              <th scope="col" className={tableHeadClass} key={label}>{label}</th>
            ))}
          </tr>
        </thead>
        <tbody className="max-[921px]:block max-[921px]:w-full">
          {rows.map((item) => {
            const status = keyStatus(item, now);
            return (
              <tr className="border-t border-border max-[921px]:my-2.5 max-[921px]:grid max-[921px]:grid-cols-2 max-[921px]:gap-3 max-[921px]:rounded-lg max-[921px]:border max-[921px]:bg-card max-[921px]:p-3.5" key={item.id}>
                <th scope="row" className={cn(tableCellClass, "text-left font-medium max-[921px]:col-span-full")}>{item.label}</th>
                <td data-label="Key" data-span="" className={cn(tableLabelClass, "max-[921px]:col-span-full")}>
                  <code className="font-mono text-xs break-all">{item.prefix}…</code>
                </td>
                <td data-label="Status" className={tableLabelClass}>
                  <span className="grid min-w-0 justify-start gap-1">
                    <StatusPill status={status} />
                    {item.expiresAt !== 0 && item.status === "Active" ? <small className={metaClass}>Expires {date(item.expiresAt)} UTC</small> : null}
                  </span>
                </td>
                <td data-label="Last used" className={tableLabelClass}>{item.lastUsedAt !== 0 ? date(item.lastUsedAt) : "Never"}</td>
                <td data-label="Created" className={tableLabelClass}>{date(item.createdAt)}</td>
                <td data-label="Daily / total cap" className={tableLabelClass}>
                  <span className="grid gap-1">
                    {item.dailyCap !== 0 ? creditBalance(item.dailyCap) : "—"} / {item.cap !== 0 ? creditBalance(item.cap) : "—"}
                    <small className={metaClass}>Today {creditBalance(item.daySpent)}</small>
                  </span>
                </td>
                <td data-label="Actions" data-span="" data-keys-actions="" className={cn(tableLabelClass, "text-right max-[921px]:col-span-full max-[921px]:text-left max-[921px]:empty:hidden")}>
                  {item.status === "Active" && item.project === "" && (
                    <span className="flex flex-wrap justify-end gap-2 max-[921px]:[&_button]:min-h-11">
                      <Button type="button" variant="ghost" size="sm" aria-label={`Edit ${item.label}`} disabled={busy} onClick={(event) => onEdit(item, event.currentTarget)}>Edit</Button>
                      <Button type="button" variant="ghost" size="sm" aria-label={`Revoke ${item.label}`} disabled={busy} onClick={(event) => onRevoke(item, event.currentTarget)}>Revoke</Button>
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </Table>
    </div>
  );
}

function KeysConsole() {
  const session = useSession();
  const remote = useRemote("workspace-keys");
  const { state, error } = remote;
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState("");
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  const [revoke, setRevoke] = useState<Key | null>(null);
  const [editing, setEditing] = useState<Key | null>(null);
  const createButtonRef = useRef<HTMLButtonElement>(null);
  const rowActionRef = useRef<HTMLButtonElement>(null);
  const [status, setStatus] = useState("");
  const signedIn = session.state?.tag === "SignedIn";
  const data = state?.keys;
  const [now] = useState(() => Date.now());
  const message = failure || error || "";

  function cancelRowAction() {
    setEditing(null);
    setRevoke(null);
    rowActionRef.current?.focus();
  }

  function capInvalid(cap: number, dailyCap: number) {
    return cap < 0 || dailyCap < 0;
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = formFields(event.currentTarget);
    if (capInvalid(values.cap, values.dailyCap)) {
      setFailure("Caps start at $0.01 and may use at most six decimal places.");
      return;
    }
    if (values.scopes.length === 0) {
      setFailure("Choose at least one endpoint scope.");
      return;
    }
    setBusy(true);
    setFailure("");
    setKey("");
    try {
      const full = secret();
      const hash = await sha256(full);
      const ok = await remote.send({
        type: "create",
        id: crypto.randomUUID(),
        label: values.name || "Workspace key",
        prefix: full.slice(0, 20),
        hash,
        project: "",
        scopes: values.scopes,
        cap: values.cap,
        dailyCap: values.dailyCap,
        expiresAt: values.expiresAt,
        now: Date.now(),
      });
      if (!ok) throw new Error("Could not create the key.");
      setKey(full);
      setOpen(false);
      setStatus("");
    } catch (cause) {
      setFailure(cause instanceof Error ? cause.message : "Could not create the key.");
    } finally {
      setBusy(false);
    }
  }

  async function update(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    const values = formFields(event.currentTarget);
    if (capInvalid(values.cap, values.dailyCap)) {
      setFailure("Caps start at $0.01 and may use at most six decimal places.");
      return;
    }
    setBusy(true);
    setFailure("");
    try {
      const ok = await remote.send({
        type: "update",
        id: editing.id,
        label: values.name || editing.label,
        cap: values.cap,
        dailyCap: values.dailyCap,
        expiresAt: values.expiresAt,
        now: Date.now(),
      });
      if (!ok) throw new Error("Could not update the key.");
      setEditing(null);
      setStatus("API key updated.");
      createButtonRef.current?.focus();
    } catch (cause) {
      setFailure(cause instanceof Error ? cause.message : "Could not update the key.");
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    if (!revoke) return;
    setBusy(true);
    setFailure("");
    try {
      const ok = await remote.send({ type: "revoke", id: revoke.id });
      if (!ok) throw new Error("Could not revoke the key.");
      setRevoke(null);
      setStatus("API key revoked.");
      createButtonRef.current?.focus();
    } catch (cause) {
      setFailure(cause instanceof Error ? cause.message : "Could not revoke the key.");
    } finally {
      setBusy(false);
    }
  }

  function editKey(item: Key, control: HTMLButtonElement) {
    rowActionRef.current = control;
    setOpen(false);
    setKey("");
    setRevoke(null);
    setStatus("");
    setEditing(item);
    setFailure("");
  }

  function revokeKey(item: Key, control: HTMLButtonElement) {
    rowActionRef.current = control;
    setOpen(false);
    setKey("");
    setEditing(null);
    setStatus("");
    setRevoke(item);
  }

  return (
    <div className="grid min-w-0 gap-4 pb-7">
      <WorkspaceHeading icon={KeyRound} title="API keys" description="Issue keys, set spending limits, and revoke access.">
        <Button
          type="button"
          ref={createButtonRef}
          disabled={!signedIn || busy}
          aria-expanded={open}
          onClick={() => {
            if (open) {
              document.getElementById("key-form-heading")?.focus();
              return;
            }
            setEditing(null);
            setRevoke(null);
            setStatus("");
            setOpen(true);
            setKey("");
            setFailure("");
          }}
        >
          <Plus size={17} /> Create key
        </Button>
      </WorkspaceHeading>
      {message && <Alert variant="destructive" className="bg-destructive/10">{message}</Alert>}
      {error && <Button type="button" variant="ghost" size="sm" className="w-max" onClick={() => reconnectMachine("workspace-keys")}>Reload keys</Button>}
      <div role="status" className="sr-only">{status}</div>
      {signedIn && !!key && (
        <section className={cn(panelClass, "flex flex-wrap items-center justify-between gap-4 border-primary/50 bg-primary/10")} aria-label="New API key">
          <div className="grid min-w-0 gap-2">
            <h2 ref={focusHeading} tabIndex={-1} className={headingClass}>Save your new key</h2>
            <p className={captionClass}>Store it securely. The full key is shown once.</p>
            <code className="w-max max-w-full rounded-md border border-border bg-background px-2.5 py-2 font-mono text-xs break-all">{key}</code>
          </div>
          <div className={actionRowClass}>
            <CopyButton value={key} label="Copy key" className={copyButtonClass} />
            <Button type="button" variant="ghost" size="sm" onClick={() => { setKey(""); createButtonRef.current?.focus(); }}>Done</Button>
          </div>
        </section>
      )}
      {signedIn && open && (
        <form className={cn(panelClass, "grid gap-4")} onSubmit={(event) => void create(event)}>
          <h2 id="key-form-heading" ref={focusHeading} tabIndex={-1} className={headingClass}>Create an API key</h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className={fieldGroupClass}>
              <Label htmlFor="key-name">Name</Label>
              <Input id="key-name" name="name" maxLength={60} placeholder="CI, notebook, or app" />
            </div>
            <CapFields now={now} />
          </div>
          <KeyScopeFields />
          <div className={actionRowClass}>
            <Button type="submit" loading={busy}>Create key</Button>
            <Button type="button" variant="ghost" onClick={() => { setOpen(false); createButtonRef.current?.focus(); }} disabled={busy}>Cancel</Button>
          </div>
        </form>
      )}
      {signedIn && editing && (
        <form className={cn(panelClass, "grid gap-4")} onSubmit={(event) => void update(event)} key={editing.id}>
          <h2 id="key-form-heading" ref={focusHeading} tabIndex={-1} className={headingClass}>Edit {editing.label}</h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className={fieldGroupClass}>
              <Label htmlFor="key-name">Name</Label>
              <Input id="key-name" name="name" maxLength={60} defaultValue={editing.label} />
            </div>
            <CapFields editing={editing} now={now} />
          </div>
          <div className={actionRowClass}>
            <Button type="submit" loading={busy}>Save changes</Button>
            <Button type="button" variant="ghost" onClick={cancelRowAction} disabled={busy}>Cancel</Button>
          </div>
        </form>
      )}
      {signedIn && revoke && (
        <div className={cn(panelClass, "flex flex-wrap items-center justify-between gap-4 border-destructive/50 bg-destructive/10")}>
          <div className="grid min-w-0 gap-2">
            <h2 ref={focusHeading} tabIndex={-1} className={headingClass}>Revoke {revoke.label}?</h2>
            <p className={captionClass}>Clients using this key will lose API access immediately.</p>
          </div>
          <div className={actionRowClass}>
            <Button variant="destructive" type="button" loading={busy} onClick={() => void disable()}>Revoke key</Button>
            <Button variant="ghost" type="button" onClick={cancelRowAction} disabled={busy}>Cancel</Button>
          </div>
        </div>
      )}
      <div className={cn(panelClass, "p-0 max-md:border-0 max-md:bg-transparent")}>
        {signedIn && data?.length ? (
          <KeysTable rows={data} now={now} busy={busy} onEdit={editKey} onRevoke={revokeKey} />
        ) : (
          <div className="p-4">
            <EmptyState title={signedIn && error ? "API keys unavailable" : signedIn && !data ? "Loading keys…" : "No API keys to show"} icon={<KeyRound size={23} />}>
              <p className={captionClass}>{!signedIn ? "Connect a Solana wallet to open your workspace." : error ? "Try reloading the list." : data ? "Create a key to call the API from your own client." : "Getting your workspace keys."}</p>
              {signedIn && error ? <Button variant="ghost" size="sm" type="button" onClick={() => reconnectMachine("workspace-keys")}>Reload keys</Button> : <a className="inline-flex items-center gap-1 text-sm text-primary hover:underline" href="/docs/quickstart">Read the quickstart <ArrowUpRight size={15} /></a>}
            </EmptyState>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * @model spec/app/keys.md
 * @design packages/design-system/design.md#layout-and-effects
 */
export function KeysRoute() {
  return <ConsoleFrame section="Keys"><KeysConsole /></ConsoleFrame>;
}

export function render(page: Page): ReactNode {
  if (page.tag !== "Console" || page.section !== "Keys") return null;
  return <KeysRoute />;
}
