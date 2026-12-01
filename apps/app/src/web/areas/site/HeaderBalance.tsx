// spec/app/session.md, "Story: Sign in with a wallet"; spec/app/billing/deposits.md, "Story: Open a payment intent"; spec/app/billing/ledger.md, "Story: Move credit"
import { Wallet } from "lucide-react";
import { Skeleton, cn, focusRing } from "@repo/ui";
import { balanceOf } from "../../../../gen/app__billing__ledger.ts";
import { useRemote } from "../../remote.ts";
import { useSession } from "../../session.ts";
import { creditBalance } from "../console/bits.tsx";
import { useBillingCluster, WalletControl } from "../console/wallet.tsx";

export type HeaderBalanceProps = { balanceMicros: number | undefined };

/**
 * @model spec/app/billing/ledger.md
 * @design packages/design-system/design.md#layout-and-effects
 */
export function HeaderBalance({ balanceMicros }: HeaderBalanceProps) {
  const balance = balanceMicros === undefined ? undefined : creditBalance(balanceMicros);

  return (
    <a className={cn(
      focusRing,
      "inline-flex min-h-11 min-w-11 items-center gap-2 rounded-control border border-border bg-card px-2.5 text-sm font-560 text-muted-foreground hover:bg-secondary hover:text-foreground",
      "[@media(width<=1280px)]:flex-col [@media(width<=1280px)]:justify-center [@media(width<=1280px)]:gap-0 [@media(width<=1280px)]:px-1.5 [@media(width<=1280px)]:leading-tight",
    )} href="/console/billing#buy-credits" data-header-balance=""
      aria-label={balance === undefined ? "Loading credit balance. Add credits" : `Credits ${balance}. Add credits`}
    >
      <Wallet size={16} className="shrink-0 [@media(width<=1280px)]:hidden" aria-hidden="true" />
      <span className="[@media(width<=1280px)]:text-xs">Credits</span>
      {balance === undefined ? <Skeleton className="h-3.5 w-11" /> : <strong className="max-w-full truncate font-570 tabular-nums text-foreground [@media(width<=420px)]:text-xs" title={balance}>{balance}</strong>}
    </a>
  );
}

function WalletBalance({ wallet }: { wallet: string }) {
  const { state } = useRemote("billing-ledger");
  return <HeaderBalance balanceMicros={state === undefined ? undefined : balanceOf(state, wallet)} />;
}

export function HeaderAccount() {
  const session = useSession();
  const cluster = useBillingCluster();
  const wallet = session.state?.tag === "SignedIn" ? session.state.wallet : undefined;
  return (
    <div className={cn(
      "flex min-w-0 items-center gap-2 [@media(width<=1120px)]:gap-1",
      "[@media(width<=1120px)]:[&_[data-wallet-button]]:size-11 [@media(width<=1120px)]:[&_[data-wallet-button]]:p-0",
      "[@media(width<=1120px)]:[&_:is([data-wallet-button-label],[data-wallet-button-chevron])]:hidden",
    )} data-header-account="">
      {wallet && <WalletBalance wallet={wallet} />}
      <WalletControl wallet={wallet} cluster={cluster} checkingAccount={session.state === undefined && !session.error}
        onSignIn={async (address) => {
          const verified = await session.refresh();
          return verified?.tag === "SignedIn" && verified.wallet === address;
        }}
        onSignOut={() => session.send({ type: "signOut" })} />
    </div>
  );
}
