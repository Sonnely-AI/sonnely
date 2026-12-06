// spec/app/billing/payouts.md, "Story: Prepare a margin payout"
import { CopyButton } from "../../../components/CopyButton.tsx";
import { useState, type FormEvent } from "react";
import { z } from "zod";
import { Table, Select, Button, Input, Textarea } from "@repo/ui";
import type { Payout, PayoutStatus } from "../../../../gen/app__billing__payouts.ts";
import { creditBalance, dateTime, parseCreditAmount, shorten } from "../console/bits.tsx";
import { browserJson } from "../../browser-transport.vibe";
import { useSession } from "../../session.ts";
import { ProviderCosts } from "./api.ts";
import { useAdminRead } from "./use-admin-read.ts";
import { EmptyState, Pill, adminErrorClass, adminGridClass, adminMetricGridClass, adminPanelClass } from "./ui.tsx";

const positionSchema = z.object({
  throughEntry: z.number(),
  chargeTotal: z.number(),
  marginMicros: z.number(),
  committedMicros: z.number(),
  liveMicros: z.number(),
  paidMicros: z.number(),
  availableMicros: z.number(),
  creditLiabilityMicros: z.number(),
});

const videoReviewSchema = z.object({
  rows: z.array(z.object({
    wallet: z.string(), ref: z.string(), upstream: z.string(), stage: z.string(), maxCharge: z.number(),
    held: z.number(), charged: z.number().nullable(), evidence: z.string().nullable(), operator: z.string().nullable(), recordedAt: z.number().nullable(), applied: z.boolean().default(false),
  })),
});
type Reconciliation = ProviderCosts & { videos: z.infer<typeof videoReviewSchema>["rows"] | null };

const payoutStatusSchema = z.union([
  z.object({ tag: z.literal("Prepared") }),
  z.object({ tag: z.literal("Executed"), signature: z.string(), executedAt: z.number() }),
  z.object({ tag: z.literal("Verified"), signature: z.string(), verifiedAt: z.number() }),
  z.object({ tag: z.literal("Failed"), signature: z.string(), failedAt: z.number(), reason: z.string() }),
  z.object({ tag: z.literal("Cancelled"), cancelledAt: z.number(), reason: z.string() }),
]);

const payoutSchema = z.object({
  reference: z.string(),
  destination: z.string(),
  amount: z.number(),
  preparedAt: z.number(),
  throughEntry: z.number(),
  chargeTotal: z.number(),
  preparedBy: z.string(),
  lastValidBlockHeight: z.number(),
  status: payoutStatusSchema,
});

const snapshotSchema = z.object({
  ok: z.literal(true),
  enabled: z.boolean(),
  cluster: z.string().optional(),
  treasury: z.string().optional(),
  payoutWallet: z.string(),
  position: positionSchema,
  payouts: z.array(payoutSchema),
});

type Snapshot = z.infer<typeof snapshotSchema>;

const commandAnswerSchema = z.object({
  ok: z.boolean(),
  payout: payoutSchema.optional(),
  transaction: z.string().optional(),
  lastValidBlockHeight: z.number().optional(),
  pending: z.boolean().optional(),
});
const errorSchema = z.object({ error: z.string().optional() });

type PrepareAnswer = z.infer<typeof commandAnswerSchema>;
async function loadReconciliation(): Promise<Reconciliation> {
  const response = await browserJson("/api/admin/provider-costs");
  if (!response.ok) {
    throw new Error(errorSchema.safeParse(response.value).data?.error ?? "Provider reconciliation could not be loaded.");
  }
  const report = ProviderCosts.parse(response.value);
  const videos = report.canReconcile ? await browserJson("/api/admin/consumer-video/reviews") : null;
  return { ...report, videos: videos?.ok ? videoReviewSchema.parse(videos.value).rows : null };
}

function nanoUsd(value: number) {
  return "$" + (value / 1_000_000_000).toFixed(6);
}

function ProviderReconciliationPanel() {
  const [revision, setRevision] = useState(0);
  const result = useAdminRead(loadReconciliation, undefined, revision);
  const current = result?.revision === revision ? result : undefined;
  const report = current?.data;
  return (
    <section className={adminPanelClass}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div>
          <h2>Provider reconciliation</h2>
          <p className="text-sm text-muted-foreground">NEAR statement rows joined to completed customer inference.</p>
        </div>
        <Button variant="outline" size="sm" type="button" onClick={() => setRevision((value) => value + 1)}>Refresh</Button>
      </div>
      {current?.error ? <p className={adminErrorClass} role="alert">{current.error}</p> : !report ? <p role="status">Loading reconciliation…</p> : (
        <>
          <dl className={adminMetricGridClass}>
            <Metric label="Reconciled">{report.reconciled.toLocaleString()}</Metric>
            <Metric label="Pending">{report.pending.toLocaleString()}</Metric>
            <Metric label="Customer charges">{creditBalance(report.customerMicros)}</Metric>
            <Metric label="Provider cost">{nanoUsd(report.providerNano)}</Metric>
          </dl>
          {report.rows.length === 0 ? <EmptyState title="No completed provider rows" hint="Rows appear after an inference completes and its provider request is bound." /> : (
            <div role="group" aria-label="Scrollable provider reconciliation table" tabIndex={0} className="w-full overflow-x-auto focus-visible:outline-2 focus-visible:outline-ring">
              <Table aria-label="Provider reconciliation rows">
                <thead><tr><th scope="col">Request</th><th scope="col">Provider request</th><th scope="col" className="text-right">Customer charge</th><th scope="col" className="text-right">Provider cost</th><th scope="col">Status</th></tr></thead>
                <tbody>
                  {report.rows.map((row) => (
                    <tr key={row.reference}>
                      <th scope="row">{shorten(row.reference)}</th>
                      <td>{shorten(row.inferenceId)}</td>
                      <td className="text-right tabular-nums">{creditBalance(row.customerMicros)}</td>
                      <td className="text-right tabular-nums">{row.providerNano == null ? "—" : nanoUsd(row.providerNano)}</td>
                      <td><Pill tone={row.status === "reconciled" ? "ok" : "warn"}>{row.status}</Pill></td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>
          )}
          {report.canReconcile ? <h3>Video review rows</h3> : null}
          {report.canReconcile && report.videos === null ? (
            <p className={adminErrorClass} role="alert">Video reviews are unavailable.</p>
          ) : report.videos === null ? null : report.videos.length === 0 ? (
            <p className="text-sm text-muted-foreground">No video is waiting for review or has a recorded release decision.</p>
          ) : (
            <div role="group" aria-label="Scrollable video review table" tabIndex={0} className="w-full overflow-x-auto focus-visible:outline-2 focus-visible:outline-ring">
              <Table aria-label="Video review rows">
                <thead><tr><th scope="col">Video</th><th scope="col">Customer</th><th scope="col">Provider request</th><th scope="col">Stage</th><th scope="col" className="text-right">Held</th><th scope="col">Decision</th></tr></thead>
                <tbody>
                  {report.videos.map((row) => (
                    <tr key={row.ref}>
                      <th scope="row">{shorten(row.ref)}</th>
                      <td>{shorten(row.wallet)}</td>
                      <td>{row.upstream ? shorten(row.upstream) : "—"}</td>
                      <td><Pill tone={row.stage === "review" ? "warn" : row.stage === "failed" ? "ok" : "muted"}>{row.stage}</Pill></td>
                      <td className="text-right tabular-nums">{creditBalance(row.held)}</td>
                      <td>{row.evidence == null ? "Pending" : (row.applied ? "Released by " : "Recorded by ") + shorten(row.operator ?? "") + " · " + row.evidence}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </div>
          )}
        </>
      )}
    </section>
  );
}


async function loadSnapshot(): Promise<Snapshot> {
  const response = await browserJson("/api/admin/payouts");
  if (!response.ok) {
    throw new Error(errorSchema.safeParse(response.value).data?.error ?? "The payout position could not be loaded.");
  }
  return snapshotSchema.parse(response.value);
}

async function post(path: string, body: unknown) {
  const response = await browserJson(path, { method: "POST", value: body });
  if (!response.ok) {
    throw new Error(errorSchema.safeParse(response.value).data?.error ?? "The payout request was refused.");
  }
  return commandAnswerSchema.parse(response.value);
}

function statusText(status: PayoutStatus) {
  return status.tag.toLowerCase();
}

function statusTone(status: PayoutStatus): "ok" | "warn" | "error" | "info" | "muted" {
  if (status.tag === "Verified") return "ok";
  if (status.tag === "Failed" || status.tag === "Cancelled") return "error";
  if (status.tag === "Executed") return "info";
  return "warn";
}

function signatureOf(status: PayoutStatus) {
  return "signature" in status ? status.signature : "";
}

function statusTime(status: PayoutStatus) {
  if (status.tag === "Executed") return status.executedAt;
  if (status.tag === "Verified") return status.verifiedAt;
  if (status.tag === "Failed") return status.failedAt;
  if (status.tag === "Cancelled") return status.cancelledAt;
  return undefined;
}

function Metric({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function PayoutDeskLoaded({ first }: { first: Snapshot }) {
  const [snapshot, setSnapshot] = useState(first);
  const [amount, setAmount] = useState("");
  const [version, setVersion] = useState<0 | 1>(1);
  const [reference, setReference] = useState("");
  const [signature, setSignature] = useState("");
  const [prepared, setPrepared] = useState<PrepareAnswer>();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const live = snapshot.payouts.find((payout) => payout.status.tag === "Prepared" || payout.status.tag === "Executed");
  const selectedReference = reference || live?.reference || "";
  const position = snapshot.position;

  async function refresh() {
    setSnapshot(await loadSnapshot());
  }

  async function run(action: () => Promise<string>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      setNotice(await action());
      await refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The payout request failed.");
    } finally {
      setBusy(false);
    }
  }

  function submitPrepare(event: FormEvent) {
    event.preventDefault();
    const micros = parseCreditAmount(amount);
    if (micros === null) {
      setError("Enter a positive USDC amount with at most six decimal places.");
      return;
    }
    void run(async () => {
      const answer = await post("/api/admin/payouts/prepare", { amount: micros, version });
      if (!answer.payout || !answer.transaction) throw new Error("The payout preparation answer was incomplete.");
      setPrepared(answer);
      setReference(answer.payout.reference);
      return "Unsigned payout transaction prepared. Sign it with the treasury wallet outside Sonnely.";
    });
  }

  function submitExecution(event: FormEvent) {
    event.preventDefault();
    void run(async () => {
      const answer = await post("/api/admin/payouts/execute", {
        reference: selectedReference,
        signature,
      });
      setSignature("");
      return answer.pending
        ? "Execution recorded. The transaction is not finalized yet; submit the same signature again after finality."
        : "Payout verified on chain with the exact prepared terms.";
    });
  }

  function cancelPrepared(payout: Payout) {
    void run(async () => {
      await post("/api/admin/payouts/cancel", { reference: payout.reference, reason: "abandoned by operator" });
      if (prepared?.payout?.reference === payout.reference) setPrepared(undefined);
      return "Prepared payout cancelled. Its margin is available again.";
    });
  }

  return (
    <div className={adminGridClass}>
      <section className={adminPanelClass}>
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div>
            <h2>Margin position</h2>
            <p className="text-sm text-muted-foreground">
              Inference markup is one eleventh of customer charges. Customer credit and upstream-cost obligations stay in the treasury.
            </p>
          </div>
          <Button variant="outline" size="sm" type="button" disabled={busy} onClick={() => void run(async () => { await refresh(); return "Position refreshed."; })}>
            Refresh
          </Button>
        </div>
        <dl className={adminMetricGridClass}>
          <Metric label="Net inference charges">{creditBalance(position.chargeTotal)}</Metric>
          <Metric label="Markup margin earned">{creditBalance(position.marginMicros)}</Metric>
          <Metric label="Live payouts">{creditBalance(position.liveMicros)}</Metric>
          <Metric label="Profit paid">{creditBalance(position.paidMicros)}</Metric>
          <Metric label="Available margin">{creditBalance(position.availableMicros)}</Metric>
          <Metric label="Customer credit liability">{creditBalance(position.creditLiabilityMicros)}</Metric>
          <Metric label="Ledger position">entry {position.throughEntry.toLocaleString()}</Metric>
        </dl>
        <p className="text-sm text-muted-foreground">
          Treasury {snapshot.treasury ? shorten(snapshot.treasury) : "unconfigured"} · payout wallet {shorten(snapshot.payoutWallet)} · {snapshot.cluster ?? "cluster unavailable"}
        </p>
        {error && <p className={adminErrorClass} role="alert">{error}</p>}
        {notice && <p role="status">{notice}</p>}
      </section>

      <section className={adminPanelClass}>
        <h2>Prepare unsigned payout</h2>
        <p className="text-sm text-muted-foreground">
          Sonnely builds the exact USDC transfer from treasury to the configured payout wallet. It never accepts or stores the treasury key.
        </p>
        <form className="flex flex-wrap items-center gap-[9px]" onSubmit={submitPrepare}>
          <label>
            <span className="text-sm text-muted-foreground">Amount in USDC</span>
            <Input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" placeholder="0.00" />
          </label>
          <label>
            <span className="text-sm text-muted-foreground">Transaction version</span>
            <Select value={version} onChange={(event) => setVersion(Number(event.target.value) as 0 | 1)}>
              <option value={1}>v1</option>
              <option value={0}>v0</option>
            </Select>
          </label>
          <Button type="submit" disabled={busy || !snapshot.enabled || position.availableMicros <= 0 || Boolean(live)}>
            Prepare payout
          </Button>
        </form>
        {live && <p className="text-sm text-muted-foreground">Finish, fail, or cancel the live payout before preparing another.</p>}
        {prepared?.transaction && prepared.payout && (
          <div className="grid content-start gap-3">
            <h3>Unsigned transaction for {shorten(prepared.payout.reference)}</h3>
            <Textarea readOnly rows={7} value={prepared.transaction} aria-label="Unsigned payout transaction" />
            <div data-site-actions="">
              <CopyButton variant="ghost" value={prepared.transaction} label="Copy unsigned transaction" />
              {prepared.lastValidBlockHeight !== undefined && <span className="text-sm text-muted-foreground">Last valid block {prepared.lastValidBlockHeight.toLocaleString()}</span>}
            </div>
          </div>
        )}
      </section>

      <section className={adminPanelClass}>
        <h2>Record execution</h2>
        <p className="text-sm text-muted-foreground">
          After signing and submitting externally, paste the transaction signature. Sonnely reads the finalized chain transaction and records it only when signer, reference, destination, asset, and amount match.
        </p>
        <form className="flex flex-wrap items-center gap-[9px]" onSubmit={submitExecution}>
          <label>
            <span className="text-sm text-muted-foreground">Payout reference</span>
            <Input value={selectedReference} onChange={(event) => setReference(event.target.value)} placeholder="Reference" />
          </label>
          <label>
            <span className="text-sm text-muted-foreground">Transaction signature</span>
            <Input value={signature} onChange={(event) => setSignature(event.target.value)} placeholder="Signature" />
          </label>
          <Button type="submit" disabled={busy || !selectedReference || !signature.trim()}>
            Verify execution
          </Button>
        </form>
      </section>

      <section className={adminPanelClass}>
        <h2 id="payout-history">Payout history</h2>
        {snapshot.payouts.length === 0 ? (
          <EmptyState title="No payouts" hint="Prepared, executed, verified, failed, and cancelled payouts will appear here." />
        ) : (
          <div className="w-full overflow-x-auto [@media(width<=720px)]:overflow-visible">
            <Table mobileCards aria-labelledby="payout-history">
              <thead>
                <tr>
                  <th>Reference</th>
                  <th>Status</th>
                  <th className="text-right tabular-nums">Amount</th>
                  <th>Window</th>
                  <th>Prepared</th>
                  <th>Signature</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {[...snapshot.payouts].reverse().map((payout) => {
                  const changed = statusTime(payout.status);
                  return (
                    <tr key={payout.reference}>
                      <th scope="row" data-label="Reference">{shorten(payout.reference)}</th>
                      <td data-label="Status"><Pill tone={statusTone(payout.status)}>{statusText(payout.status)}</Pill></td>
                      <td className="text-right tabular-nums" data-label="Amount">{creditBalance(payout.amount)}</td>
                      <td data-label="Window">entry {payout.throughEntry.toLocaleString()} · {creditBalance(payout.chargeTotal)}</td>
                      <td data-label="Prepared">{dateTime(payout.preparedAt)}{changed ? " · " + dateTime(changed) : ""}</td>
                      <td data-label="Signature">{signatureOf(payout.status) ? shorten(signatureOf(payout.status)) : "—"}</td>
                      <td data-label="Action">
                        {payout.status.tag === "Prepared" ? (
                          <Button variant="outline" size="sm" type="button" disabled={busy} onClick={() => cancelPrepared(payout)}>
                            Cancel
                          </Button>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </div>
        )}
      </section>
    </div>
  );
}

/**
 * @model spec/app/billing/payouts.md
 * @design packages/design-system/design.md#layout-and-effects
 */
export function AdminPayouts() {
  const [revision, setRevision] = useState(0);
  const { state: session } = useSession();
  const result = useAdminRead(loadSnapshot, undefined, revision);
  const current = result?.revision === revision ? result : undefined;
  if (current?.data) return <><PayoutDeskLoaded first={current.data} /><ProviderReconciliationPanel /></>;
  return (
    <section className={adminPanelClass}>
      <h2>Margin position</h2>
      {current?.error ? (
        <>
          <p className={adminErrorClass} role="alert">{current.error}</p>
          <Button variant="outline" size="sm" onClick={() => setRevision((value) => value + 1)}>Retry</Button>
        </>
      ) : (
        <p role="status">{session?.tag === "SignedOut" ? "Sign in to view the payout position." : "Loading payout position…"}</p>
      )}
    </section>
  );
}
