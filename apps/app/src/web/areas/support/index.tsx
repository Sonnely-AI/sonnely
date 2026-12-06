// spec/app/support.md, "Story: Open a request"; spec/app/support.md, "Story: Converse on a request"
import { readDeviceValue, writeDeviceValue } from "../../device-store.vibe";
import { LifeBuoy } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { Select, Alert, Button, Card, EmptyState, Input, Label, Textarea, cn, fieldFocus } from "@repo/ui";
import type { Page } from "../../../../gen/app__nav.ts";
import { useSession } from "../../session.ts";
import type { Ticket, TicketState } from "../../../../gen/app__support.ts";
import { useRemote } from "../../remote.ts";
import { supportTicketAnchor } from "../../routes.ts";
import { ConsoleFrame } from "../console/frame.tsx";
import { WorkspaceHeading, dateTime } from "../console/bits.tsx";

const ticketStates: Record<TicketState, string> = { Open: "Open", InProgress: "In progress", Resolved: "Resolved" };
const ticketStateStyles: Record<TicketState, string> = {
  Open: "border-info/40 bg-info/10 text-info",
  InProgress: "border-warn/40 bg-warn/10 text-warn",
  Resolved: "border-ok/40 bg-ok/10 text-ok",
};
const seenKey = "sonnely.supportSeen";
const topics = ["Workspace support", "Infrastructure partnership", "Billing", "Product feedback"];
const captionClass = "text-sm text-muted-foreground";
const messageClass = "grid justify-items-start gap-1 data-[author=Staff]:justify-items-end";
const bubbleClass = "max-w-[min(100%,44rem)] rounded-sm border border-border bg-muted px-[0.8rem] py-[0.65rem] text-foreground";
const messageBodyClass = "m-0 whitespace-pre-wrap text-[0.9rem]/[1.5] [overflow-wrap:anywhere]";

function field(data: FormData, name: string) {
  const value = data.get(name);
  return typeof value === "string" ? value.trim() : "";
}

type SendEvent = (input: unknown) => Promise<boolean>;

export function render(page: Page): ReactNode {
  if (page.tag !== "Console" || page.section !== "Support") return null;
  return (
    <ConsoleFrame section="Support">
      <SupportWorkspace />
    </ConsoleFrame>
  );
}

function readSeen() {
  try {
    const parsed: unknown = JSON.parse(readDeviceValue(seenKey) ?? "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter((entry): entry is [string, number] => typeof entry[1] === "number" && Number.isFinite(entry[1])),
    );
  } catch {
    return {};
  }
}

function SupportThread({ ticket, send }: { ticket: Ticket; send: SendEvent }) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const occurrences = new Map<string, number>();
  const replies = ticket.replies.filter((item) => item.visibility === "Public").map((item) => {
    const identity = item.time + ":" + item.author + ":" + item.body;
    const occurrence = occurrences.get(identity) ?? 0;
    occurrences.set(identity, occurrence + 1);
    return { item, key: JSON.stringify([identity, occurrence]) };
  });
  const replyId = "support-reply-" + ticket.id;

  async function sendReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = field(new FormData(form), "body");
    setBusy(true);
    setFailure("");
    try {
      const ok = await send({ type: "reply", id: ticket.id, body, now: Date.now() });
      if (ok) form.reset();
      else setFailure("Could not send the reply.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div data-support="thread" className="grid gap-4 bg-card p-4">
      <ul data-support="messages" className="m-0 grid list-none gap-[0.85rem] p-0">
        <li data-support="message" data-author="Customer" className={messageClass}>
          <div data-support="bubble" className={bubbleClass}>
            <p className={messageBodyClass}>{ticket.message}</p>
          </div>
          <span className="text-xs text-muted-foreground">{dateTime(ticket.openedAt)} · You</span>
        </li>
        {replies.map(({ item, key }) => (
          <li data-support="message" data-author={item.author} className={messageClass} key={key}>
            <div data-support="bubble" className={cn(bubbleClass, item.author === "Staff" && "border-primary/32 bg-primary/10")}>
              <p className={messageBodyClass}>{item.body}</p>
            </div>
            <span className="text-xs text-muted-foreground">
              {dateTime(item.time)} · {item.author === "Customer" ? "You" : "Support"}
            </span>
          </li>
        ))}
      </ul>
      <form className="grid gap-3" onSubmit={(event) => void sendReply(event)}>
        <div className="grid gap-2">
          <Label htmlFor={replyId}>Reply</Label>
          <Textarea id={replyId} name="body" rows={3} maxLength={4000} required placeholder="Add details or follow up on this request." />
        </div>
        {ticket.state === "Resolved" && <p className={captionClass}>Replying reopens this request.</p>}
        <div>
          <Button type="submit" variant="outline" loading={busy}>
            {busy ? "Sending…" : "Send reply"}
          </Button>
        </div>
        {failure && <Alert variant="destructive">{failure}</Alert>}
      </form>
    </div>
  );
}

function NewRequest({ email, wallet, send }: { email?: string; wallet: string; send: SendEvent }) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [notice, setNotice] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    setFailure("");
    setNotice("");
    try {
      const ok = await send({
        type: "open",
        id: crypto.randomUUID(),
        email: field(fields, "email"),
        topic: field(fields, "topic"),
        message: field(fields, "message"),
        wallet,
        now: Date.now(),
      });
      if (!ok) {
        setFailure("Could not submit the request.");
        return;
      }
      form.reset();
      setNotice("Request sent. Replies appear in your request list.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card asChild>
      <section aria-labelledby="new-request" data-support="new-request" className="min-w-0">
        <h2 className="text-base font-semibold" id="new-request">New request</h2>
        <form className="grid gap-4" onSubmit={(event) => void submit(event)}>
          <div className="grid gap-2">
            <Label htmlFor="support-email">Email</Label>
            <Input
              key={email ?? "new"}
              id="support-email"
              name="email"
              type="email"
              defaultValue={email}
              maxLength={254}
              autoComplete="email"
              required
              placeholder="you@example.com"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="support-topic">Topic</Label>
            <Select id="support-topic" name="topic" defaultValue="Workspace support" className={cn(fieldFocus, "h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground disabled:cursor-not-allowed disabled:opacity-50")}>
              {topics.map((topic) => (
                <option key={topic}>{topic}</option>
              ))}
            </Select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="support-message">Message</Label>
            <Textarea id="support-message" name="message" rows={5} maxLength={3000} required placeholder="How can we help?" />
          </div>
          <div>
            <Button type="submit" loading={busy}>
              {busy ? "Submitting…" : "Submit request"}
            </Button>
          </div>
          {failure && <Alert variant="destructive">{failure}</Alert>}
          {notice && <Alert variant="ok">{notice}</Alert>}
        </form>
      </section>
    </Card>
  );
}

function SignedInSupport({ wallet, reload }: { wallet: string; reload: () => void }) {
  const support = useRemote("support");
  const [seen, setSeen] = useState<Record<string, number>>(readSeen);
  const tickets = [...(support.state?.tickets ?? [])].filter((row) => row.wallet === wallet).reverse();

  function markSeen(id: string, time?: number) {
    if (!time) return;
    setSeen((current) => {
      if ((current[id] ?? 0) >= time) return current;
      const next = { ...current, [id]: time };
      try {
        writeDeviceValue(seenKey, JSON.stringify(next));
      } catch {
        return next;
      }
      return next;
    });
  }

  return (
    <>
      {support.error && <Alert variant="destructive">{support.error}</Alert>}
      <div data-support="layout" className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(20rem,0.65fr)]">
        <Card asChild>
          <section aria-labelledby="support-requests" data-support="requests" className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-semibold" id="support-requests">Your requests</h2>
              <Button type="button" variant="outline" size="sm" onClick={reload}>
                Refresh
              </Button>
            </div>
            {!support.state && !support.error ? (
              <p className={captionClass} role="status">
                Loading requests…
              </p>
            ) : support.state && !tickets.length ? (
              <EmptyState title="No support requests yet." icon={<LifeBuoy size={28} aria-hidden="true" />} />
            ) : tickets.length ? (
              <div data-support="tickets" className="grid gap-3">
                {tickets.map((row) => {
                  const visible = row.replies.filter((item) => item.visibility === "Public");
                  const staffTimes = visible.filter((item) => item.author === "Staff").map((item) => item.time);
                  const lastReplyAt = staffTimes.length ? Math.max(...staffTimes) : undefined;
                  const unread = staffTimes.length > 0 && (lastReplyAt ?? 0) > (seen[row.id] ?? 0);
                  const anchor = supportTicketAnchor(row.id);
                  return (
                    <details
                      data-support="ticket"
                      className="group overflow-clip rounded-sm border border-border bg-muted/38"
                      id={anchor}
                      open={location.hash === `#${anchor}` || undefined}
                      key={row.id}
                      onToggle={(event) => {
                        if (event.currentTarget.open) markSeen(row.id, lastReplyAt);
                      }}
                    >
                      <summary
                        data-support="ticket-summary"
                        className="flex min-h-16 cursor-pointer list-none items-center gap-3 px-4 py-[0.85rem] after:font-mono after:text-base/none after:font-620 after:text-primary after:content-['+'] group-open:border-b group-open:border-border group-open:after:content-['−'] [@media(width<=720px)]:flex-wrap [@media(width<=720px)]:p-[0.8rem] [@media(width<=720px)]:after:ms-auto [&::-webkit-details-marker]:hidden"
                      >
                        <span className="grid min-w-0 gap-1 [@media(width<=720px)]:basis-full">
                          <span className="truncate text-sm font-medium text-foreground">{row.topic}</span>
                          <span className="text-xs text-muted-foreground">
                            {dateTime(lastReplyAt ?? row.updatedAt)}
                            {visible.length ? " · " + visible.length + (visible.length === 1 ? " reply" : " replies") : ""}
                          </span>
                        </span>
                        <span className="ms-auto flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                          {unread && (
                            <span className="inline-flex rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 font-mono text-xs text-primary">
                              New reply
                            </span>
                          )}
                          <span className={cn("inline-flex rounded-full border px-2.5 py-1 font-mono text-xs", ticketStateStyles[row.state])}>
                            {ticketStates[row.state]}
                          </span>
                        </span>
                      </summary>
                      <SupportThread ticket={row} send={(input) => support.send(input)} />
                    </details>
                  );
                })}
              </div>
            ) : null}
          </section>
        </Card>
        <NewRequest email={tickets[0]?.email} wallet={wallet} send={(input) => support.send(input)} />
      </div>
    </>
  );
}

function SupportSession() {
  const session = useSession();
  const [revision, setRevision] = useState(0);
  const wallet = session.state?.tag === "SignedIn" ? session.state.wallet : "";
  return (
    <>
      <WorkspaceHeading
        icon={LifeBuoy}
        title="Support"
        description="Open a request and follow replies from the team."
      />
      {!wallet ? (
        <Card asChild>
          <section className="grid justify-items-center gap-3 py-8 text-center" aria-labelledby="support-signin">
            <span className="grid size-11 place-items-center rounded-full border border-border bg-secondary text-secondary-foreground">
              <LifeBuoy size={22} aria-hidden="true" />
            </span>
            <h2 className="text-base font-semibold" id="support-signin">Sign in to view support requests</h2>
            <p className={captionClass}>Connect a Solana wallet to open a request and follow replies here.</p>
          </section>
        </Card>
      ) : (
        <SignedInSupport key={revision} wallet={wallet} reload={() => setRevision((current) => current + 1)} />
      )}
    </>
  );
}

/**
 * @model spec/app/support.md
 * @design packages/design-system/design.md#layout-and-effects
 */
export function SupportWorkspace() {
  return (
    <div data-support="workspace" className="isolate grid min-w-0 gap-4 pb-7 font-sans text-foreground">
      <SupportSession />
    </div>
  );
}
