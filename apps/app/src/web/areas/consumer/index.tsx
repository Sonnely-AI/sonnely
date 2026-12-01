// spec/app/nav.md, "Story: Move around"
import { balanceOf } from "../../../../gen/app__billing__ledger.ts";
import type { Page } from "../../../../gen/app__nav.ts";
import { useRemote } from "../../remote.ts";
import { useSession } from "../../session.ts";
import { useBillingCluster, WalletControl } from "../console/wallet.tsx";
import { ThemeSurface } from "../site/chrome.tsx";
import { Home } from "../site/home.tsx";
import { ConsumerBalance } from "./ConsumerBalance.tsx";
import { UnifiedChat } from "./UnifiedChat.tsx";

function ChatAccount() {
  const session = useSession();
  const cluster = useBillingCluster();
  const wallet = session.state?.tag === "SignedIn" ? session.state.wallet : undefined;
  const ledger = useRemote("billing-ledger");
  const available = wallet !== undefined && ledger.state !== undefined ? balanceOf(ledger.state, wallet) : undefined;
  return (
    <div className="[@media(width<=980px)]:[&_[data-wallet-button]]:size-11 [@media(width<=980px)]:[&_[data-wallet-button]]:p-0 [@media(width<=980px)]:[&_:is([data-wallet-button-label],[data-wallet-button-chevron])]:hidden flex shrink-0 items-center gap-2">
      {wallet && (
        <div className="hidden [@media(width>820px)]:block">
          <ConsumerBalance state={available === undefined ? { kind: "loading" } : { kind: "signed-in", balanceMicros: available }} />
        </div>
      )}
      <WalletControl wallet={wallet} cluster={cluster} checkingAccount={session.state === undefined && session.error === undefined}
        onSignIn={async (address) => {
          const verified = await session.refresh();
          return verified?.tag === "SignedIn" && verified.wallet === address;
        }}
        onSignOut={() => session.send({ type: "signOut" })} />
    </div>
  );
}

export function render(page: Page) {
  switch (page.tag) {
    case "Home":
      return <ThemeSurface current="/"><Home /></ThemeSurface>;
    case "ConsumerChat":
      return (
        <ThemeSurface current="/chat" conversation account={<ChatAccount />}>
          <UnifiedChat mode={page.mode} />
        </ThemeSurface>
      );
    default:
      return null;
  }
}
