// spec/app/admin/index.md, "Story: Read provider credit balances"
import { Button, Table } from "@repo/ui";
import { RefreshCw } from "lucide-react";
import { useState } from "react";
import type { ProviderCredit } from "../../../../gen/app__admin.ts";
import { readProviderCredits } from "./provider-credits.vibe";
import { adminPanelClass, Spinner } from "./ui.tsx";
import { useAdminRead } from "./use-admin-read.ts";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 6 });
const creditUnits = new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 });
const status = {
  ProviderUnconfigured: "No key configured",
  ProviderUnsupported: "Balance API not exposed",
  ProviderUnavailable: "Balance unavailable",
} as const;

function CreditAmounts({ credit }: { credit: ProviderCredit }) {
  if (credit.tag !== "ProviderAvailable") return <span className="text-muted-foreground">{status[credit.tag]}</span>;
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 font-mono">
      {credit.amounts.map(({ unit, micros }) => (
        <li key={unit}>{unit === "USD" ? usd.format(micros / 1_000_000) : `${creditUnits.format(micros / 1_000_000)} ${unit}`}</li>
      ))}
    </ul>
  );
}

export function AdminKeys() {
  const [revision, setRevision] = useState(0);
  const balances = useAdminRead(readProviderCredits, undefined, revision);
  const busy = balances?.revision !== revision;

  return (
    <section aria-label="Provider credit balances" aria-busy={busy} className={adminPanelClass}>
      <div className="flex justify-end">
        <Button variant="outline" size="sm" disabled={busy} onClick={() => setRevision(revision + 1)}>
          <RefreshCw size={15} aria-hidden="true" />
          Refresh balances
        </Button>
      </div>
      {balances?.data ? (
        <Table>
          <thead>
            <tr>
              <th scope="col">Provider</th>
              <th scope="col">Credit balance</th>
            </tr>
          </thead>
          <tbody>
            {balances.data.map(({ name, credit }) => (
              <tr key={name}>
                <th scope="row">{name}</th>
                <td><CreditAmounts credit={credit} /></td>
              </tr>
            ))}
          </tbody>
        </Table>
      ) : balances?.error ? (
        <p role="status" className="text-muted-foreground">{balances.error}</p>
      ) : (
        <Spinner label="Reading provider balances…" />
      )}
    </section>
  );
}
