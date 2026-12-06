// spec/app/usage.md, "Story: Resolve held credit"
import { CopyButton } from "../../../components/CopyButton.tsx";
import { SearchX } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Table, Select, Button, EmptyState, Input, Label, Textarea, cn } from "@repo/ui";
import { creditBalance, dateTime, parseCreditAmount, shorten } from "../console/bits.tsx";
import { models } from "./model-display.ts";

import type { HeldCreditQueue } from "./api.ts";

type HeldStatus = "pending" | "unreported";
type Resolution = "release" | "settle";

export type HeldCreditReview = {
  id: string;
  kind: "usage" | "video";
  wallet: string;
  videoRef?: string;
  resolution: Resolution;
  charged: number | null;
  held: number;
  evidence: string;
};

const captionClass = "text-sm text-muted-foreground";
const pillClass = "inline-flex rounded-full border px-2.5 py-1 font-mono text-xs whitespace-nowrap";
const heldStatusStyles: Record<HeldStatus, string> = {
  pending: "border-warn/40 bg-warn/10 text-warn",
  unreported: "border-border bg-muted text-muted-foreground",
};
const resolutionStyles: Record<Resolution, string> = {
  release: "border-info/40 bg-info/10 text-info",
  settle: "border-ok/40 bg-ok/10 text-ok",
};
const resolutionLabels: Record<Resolution, string> = { release: "Released", settle: "Settled" };

function formText(fields: FormData, name: string) {
  const value = fields.get(name);
  return typeof value === "string" ? value : "";
}

export function CreditRecovery({
  data,
  busy,
  onResolve,
}: {
  data: HeldCreditQueue | null;
  busy: boolean;
  onResolve: (review: HeldCreditReview) => Promise<boolean>;
}) {
  const [selected, setSelected] = useState("");
  const row = data?.held.find(({ id }) => id === selected);

  async function review(event: FormEvent<HTMLFormElement>, reservation: HeldCreditQueue["held"][number]) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const resolution = reservation.kind === "video" ? "release" : formText(fields, "resolution") === "settle" ? "settle" : "release";
    const charged = resolution === "release" ? 0 : parseCreditAmount(formText(fields, "charge"));
    if (await onResolve({
      id: reservation.id,
      kind: reservation.kind,
      wallet: reservation.wallet,
      videoRef: reservation.videoRef,
      resolution,
      charged,
      held: reservation.cost,
      evidence: formText(fields, "evidence"),
    })) setSelected("");
  }

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-border bg-card p-6 text-card-foreground shadow-sm">
      <h2 id="credit-recovery-heading" className="text-base font-semibold">Held credits</h2>
      <p className={captionClass}>
        Review provider evidence before resolving a reservation. Usage requests appear after 15 minutes;
        videos appear when delivery is uncertain.
      </p>
      {!data ? (
        <EmptyState title="Recovery queue unavailable" icon={<SearchX size={20} aria-hidden="true" />}>
          <p className={captionClass}>Refresh the admin overview to retry fetching held credits.</p>
        </EmptyState>
      ) : data.held.length ? (
        <div
          className="w-full overflow-x-auto"
          role="region"
          aria-labelledby="credit-recovery-heading"
          tabIndex={0}
        >
          <Table>
            <thead>
              <tr>
                <th>Wallet</th>
                <th>Workload</th>
                <th>Received</th>
                <th className="text-right">Held</th>
                <th>Review</th>
              </tr>
            </thead>
            <tbody>
              {data.held.map((item) => (
                <tr key={item.id}>
                  <td>
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                      <code className="truncate" title={item.wallet}>{shorten(item.wallet)}</code>
                      <CopyButton variant="ghost" value={item.wallet} label="Copy wallet" />
                    </span>
                  </td>
                  <th scope="row">{item.kind === "video" ? "Private video" : models.find(({ id }) => id === item.model)?.name ?? item.model}</th>
                  <td>{dateTime(item.created)}</td>
                  <td className="text-right font-mono">{creditBalance(item.cost)}</td>
                  <td>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-expanded={selected === item.id}
                      onClick={() => setSelected(selected === item.id ? "" : item.id)}
                    >
                      Review
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </div>
      ) : (
        <EmptyState title="No held credits" icon={<SearchX size={20} aria-hidden="true" />}>
          <p className={captionClass}>Usage requests appear after 15 minutes; videos appear when delivery is uncertain.</p>
        </EmptyState>
      )}
      {row && (
        <form
          className="grid max-w-[40rem] gap-3.5"
          key={row.id}
          onSubmit={(event) => void review(event, row)}
        >
          <p className={captionClass}>
            Request <code className="break-all" title={row.id}>{row.id}</code>{" "}
            <CopyButton variant="ghost" value={row.id} label="Copy request ID" />{" "}
            <span className={cn(pillClass, heldStatusStyles[row.status])}>{row.status}</span>
          </p>
          {row.providerRequest && (
            <p className={captionClass}>
              Provider request <code className="break-all" title={row.providerRequest}>{row.providerRequest}</code>{" "}
              <CopyButton variant="ghost" value={row.providerRequest} label="Copy provider request ID" />
            </p>
          )}
          {row.kind === "usage" && (
            <>
              <div className="grid gap-2">
                <Label htmlFor="credit-resolution">Resolution</Label>
                <Select id="credit-resolution" name="resolution" >
                  <option value="release">Release the full reservation</option>
                  <option value="settle">Record the final charge and release the remainder</option>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="credit-charge">Final charge in USDC, if settling</Label>
                <Input id="credit-charge" name="charge" type="text" inputMode="decimal" maxLength={24} placeholder="0.000001" />
              </div>
            </>
          )}
          {row.kind === "video" && (
            <p className={captionClass}>Release the full reservation only when the provider evidence shows the video was not delivered.</p>
          )}
          <div className="grid gap-2">
            <Label htmlFor="credit-evidence">Provider receipt or investigation note</Label>
            <Textarea id="credit-evidence" name="evidence" rows={3} minLength={8} maxLength={500} required />
          </div>
          <div>
            <Button type="submit" disabled={busy}>
              Confirm resolution
            </Button>
          </div>
        </form>
      )}
      {data && data.recent.length > 0 && (
        <details>
          <summary>Recent credit resolutions</summary>
          <ul>
            {data.recent.map((item) => (
              <li key={item.id}>
                <p>
                  {dateTime(item.created)} · {shorten(item.admin)} ·{" "}
                  <span className={cn(pillClass, resolutionStyles[item.resolution])}>
                    {resolutionLabels[item.resolution]}
                  </span>{" "}
                  {creditBalance(item.held)} held · {creditBalance(item.charged)} charged
                </p>
                <p className={captionClass}>
                  <code>{item.usage}</code> · {item.evidence}
                </p>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
