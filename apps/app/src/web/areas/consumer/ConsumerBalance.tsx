// spec/app/session.md, "Story: Sign in with a wallet"; spec/app/billing/deposits.md, "Story: Open a payment intent"; spec/app/billing/ledger.md, "Story: Move credit"
import { Wallet } from "lucide-react";
import { Button, Skeleton, cn, focusRing } from "@repo/ui";
import { creditBalance } from "../console/bits.tsx";

const fundingHref = "/console/billing#buy-credits";

const actionClass = cn(
  focusRing,
  "inline-flex min-h-9.5 items-center gap-2 rounded-control border border-border bg-card px-2.5 text-[13px] font-560 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground",
);

export type ConsumerBalanceState =
  | { kind: "loading" }
  | { kind: "signed-out"; signInHref: string }
  | { kind: "signed-in"; balanceMicros: number };

export type ConsumerBalanceProps = {
  state: ConsumerBalanceState;
};

/**
 * @model spec/app/billing/ledger.md
 * @design packages/design-system/design.md#layout-and-effects
 */
export function ConsumerBalance({ state }: ConsumerBalanceProps) {
  if (state.kind === "loading") {
    return (
      <div className={cn(actionClass, "cursor-wait")} role="status" aria-label="Loading credit balance">
        <Wallet size={16} aria-hidden="true" />
        <span>Credits</span>
        <Skeleton className="h-3.5 w-11" />
      </div>
    );
  }

  if (state.kind === "signed-in") {
    const balance = creditBalance(state.balanceMicros);
    return (
      <a className={actionClass} href={fundingHref} aria-label={`Credit balance ${balance}. Add credits`}>
        <Wallet size={16} aria-hidden="true" />
        <span>Credits</span>
        <strong className="font-570 tabular-nums text-foreground">{balance}</strong>
      </a>
    );
  }

  return (
    <Button asChild variant="outline" size="auto" className={actionClass}>
      <a href={state.signInHref}>
        <Wallet size={16} aria-hidden="true" />
        <span>Sign in</span>
      </a>
    </Button>
  );
}
