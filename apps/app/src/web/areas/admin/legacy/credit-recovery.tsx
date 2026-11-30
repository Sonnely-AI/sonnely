// spec/app/usage.md, "Story: Resolve held credit"
import { SearchX } from "lucide-react";
import { useState } from "react";
import { Button, EmptyState, Input, Label, Textarea, cn, fieldFocus } from "@repo/ui";
import { CopyButton, creditBalance, dateTime, parseCreditAmount, shorten } from "../../console/bits.tsx";
import { models } from "./lib/models.ts";
import { request } from "./wallet.tsx";

type HeldStatus = "pending" | "unreported";
type Resolution = "release" | "settle";

export type HeldCreditQueue = {
  held: {
    id: string;
    wallet: string;
    model: string;
    created: number;
    cost: number;
    status: HeldStatus;
    providerRequest?: string;
  }[];
  recent: {
    id: string;
    usage: string;
    admin: string;
    created: number;
    resolution: Resolution;
    evidence: string;
    held: number;
    charged: number;
  }[];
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
const selectClass = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground disabled:cursor-not-allowed disabled:opacity-50";

function formText(fields: FormData, name: string) {
  const value = fields.get(name);
  return typeof value === "string" ? value : "";
}

export function CreditRecovery({
  data,
  busy,
  act,
}: {
  data: HeldCreditQueue | null;
  busy: boolean;
  act: (action: () => Promise<string>) => Promise<void>;
}) {
  const [selected, setSelected] = useState("");
  const row = data?.held.find(({ id }) => id === selected);
  return (
    <section className="flex flex-col gap-4 rounded-lg border border-border bg-card p-6 text-card-foreground shadow-sm">
      <h2 id="credit-recovery-heading" className="text-base font-semibold">Held credits</h2>
      <p className={captionClass}>
        Review the provider record before resolving a reservation. In-flight requests appear here after 15
        minutes.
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
          <table>
            <thead>
              <tr>
                <th>Wallet</th>
                <th>Model</th>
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
                      <CopyButton value={item.wallet} label="Copy wallet" />
                    </span>
                  </td>
                  <th scope="row">{models.find(({ id }) => id === item.model)?.name ?? item.model}</th>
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
          </table>
        </div>
      ) : (
        <EmptyState title="No held credits" icon={<SearchX size={20} aria-hidden="true" />}>
          <p className={captionClass}>In-flight requests appear here after 15 minutes when a reservation needs review.</p>
        </EmptyState>
      )}
      {row && (
        <form
          className="grid max-w-[40rem] gap-3.5"
          key={row.id}
          onSubmit={(event) => {
            event.preventDefault();
            const fields = new FormData(event.currentTarget);
            const resolution = formText(fields, "resolution") === "settle" ? "settle" : "release";
            const charged = resolution === "release" ? 0 : parseCreditAmount(formText(fields, "charge"));
            void act(async () => {
              if (charged === null || charged > row.cost)
                throw new Error("Enter a positive USDC amount up to " + creditBalance(row.cost) + ".");
              await request("admin-resolve-credit", {
                id: row.id,
                resolution,
                charged,
                evidence: formText(fields, "evidence"),
              });
              setSelected("");
              return resolution === "release"
                ? "Credits returned to the account."
                : "Final charge recorded and remaining credits returned.";
            });
          }}
        >
          <p className={captionClass}>
            Request <code className="break-all" title={row.id}>{row.id}</code>{" "}
            <CopyButton value={row.id} label="Copy request ID" />{" "}
            <span className={cn(pillClass, heldStatusStyles[row.status])}>{row.status}</span>
          </p>
          {row.providerRequest && (
            <p className={captionClass}>
              NEAR request <code className="break-all" title={row.providerRequest}>{row.providerRequest}</code>{" "}
              <CopyButton value={row.providerRequest} label="Copy provider request ID" />
            </p>
          )}
          <div className="grid gap-2">
            <Label htmlFor="credit-resolution">Resolution</Label>
            <select id="credit-resolution" name="resolution" className={cn(fieldFocus, selectClass)}>
              <option value="release">Release the full reservation</option>
              <option value="settle">Record the final charge and release the remainder</option>
            </select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="credit-charge">Final charge in USDC, if settling</Label>
            <Input id="credit-charge" name="charge" type="text" inputMode="decimal" maxLength={24} placeholder="0.000001" />
          </div>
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
