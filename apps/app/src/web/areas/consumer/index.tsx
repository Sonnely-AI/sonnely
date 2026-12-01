// spec/app/nav.md, "Story: Move around"
import { cn } from "@repo/ui";
import type { ReactNode } from "react";
import { balanceOf } from "../../../../gen/app__billing__ledger.ts";
import type { Page } from "../../../../gen/app__nav.ts";
import { useRemote } from "../../remote.ts";
import { useSession } from "../../session.ts";
import { ChatSection } from "../console/chat.tsx";
import { TermsAcceptance, termsVersion } from "../console/terms-acceptance.tsx";
import { useBillingCluster, WalletControl } from "../console/wallet.tsx";
import { workspacePreferences } from "../console/workspace-preferences.vibe";
import { Brand, ThemeSwitch } from "../site/chrome.tsx";
import { Home } from "../site/home.tsx";
import { siteSkipLink } from "../site/ui.ts";
import { ConsumerVideo } from "./ConsumerVideo.tsx";
import { ConsumerBalance } from "./ConsumerBalance.tsx";

type ConsumerPage = Extract<Page, { tag: "Home" | "ConsumerChat" | "ConsumerVideo" }>;

const destinations = [
  { tag: "ConsumerChat", label: "Chat", href: "/chat" },
  { tag: "ConsumerVideo", label: "Video", href: "/video" },
  { tag: "Inference", label: "Developers", href: "/inference" },
];

const footer = [
  { label: "Privacy", href: "/privacy" },
  { label: "Terms", href: "/terms" },
  { label: "Support", href: "/contact" },
];

const navigationLink = "inline-flex min-h-11 items-center rounded-md px-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:px-3";

function ConsumerFrame({ page, children }: { page: ConsumerPage; children: ReactNode }) {
  const session = useSession();
  const cluster = useBillingCluster();
  const wallet = session.state?.tag === "SignedIn" ? session.state.wallet : undefined;
  const ledger = useRemote("billing-ledger");
  const available = wallet !== undefined && ledger.state !== undefined ? balanceOf(ledger.state, wallet) : undefined;
  const chat = page.tag === "ConsumerChat";
  return (
    <div className={cn("flex flex-col bg-background text-foreground", chat ? "h-dvh" : "min-h-dvh")}>
      <a className={siteSkipLink} href="#consumer-content">Skip to content</a>
      <header className="shrink-0 border-b border-border">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-x-3 px-4 pt-2 sm:flex-nowrap sm:px-7 sm:py-2">
          <Brand />
          <nav aria-label="Main navigation" className="order-last flex w-full items-center gap-1 sm:order-none sm:w-auto">
            {destinations.map(({ tag, label, href }) => (
              <a key={tag} href={href} aria-current={page.tag === tag ? "page" : undefined}
                className={cn(navigationLink, page.tag === tag ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground")}>
                {label}
              </a>
            ))}
          </nav>
          <div className="flex min-w-0 items-center gap-2">
            {wallet && <ConsumerBalance state={available === undefined ? { kind: "loading" } : { kind: "signed-in", balanceMicros: available }} />}
            <WalletControl wallet={wallet} cluster={cluster} checkingAccount={session.state === undefined && session.error === undefined}
              onSignIn={async (address) => {
                const verified = await session.refresh();
                return verified?.tag === "SignedIn" && verified.wallet === address;
              }}
              onSignOut={() => session.send({ type: "signOut" })} />
          </div>
        </div>
      </header>
      <main id="consumer-content" className={cn("min-h-0 min-w-0 flex-1", chat && "flex flex-col")}>
        {children}
      </main>
      <footer className="mx-auto flex w-full max-w-7xl shrink-0 flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 sm:px-7">
        <nav aria-label="Sonnely information" className="flex flex-wrap gap-4">
          {footer.map(({ label, href }) => <a key={href} className="py-2 text-sm text-muted-foreground hover:text-foreground hover:underline" href={href}>{label}</a>)}
        </nav>
        <ThemeSwitch compact />
      </footer>
    </div>
  );
}

function useConsumerTerms() {
  const session = useSession();
  const settings = useRemote("console");
  const crm = useRemote("admin-crm");
  const wallet = session.state?.tag === "SignedIn" ? session.state.wallet : "";
  const { crmProfile, acceptTerms } = workspacePreferences({ wallet, settings, crm });
  const needsTerms = wallet !== "" && crm.state !== undefined && (crmProfile?.termsVersion !== termsVersion || crmProfile.termsAcceptedAt === 0);
  return { wallet, terms: needsTerms ? <TermsAcceptance onAccept={acceptTerms} /> : null };
}

function ConsumerChat() {
  const { terms } = useConsumerTerms();
  return (
    <div className="mx-auto flex min-h-0 w-full max-w-4xl flex-1 flex-col px-4 py-3 sm:px-7 sm:py-5">
      <ChatSection surface="consumer" notices={terms} />
    </div>
  );
}

function ConsumerVideoPage() {
  const { wallet, terms } = useConsumerTerms();
  const ledger = useRemote("billing-ledger");
  const availableCredits = wallet && ledger.state ? balanceOf(ledger.state, wallet) : undefined;
  return <ConsumerVideo wallet={wallet || undefined} availableCredits={availableCredits} terms={terms} />;
}

export function render(page: Page) {
  switch (page.tag) {
    case "Home":
      return <ConsumerFrame page={page}><Home /></ConsumerFrame>;
    case "ConsumerChat":
      return <ConsumerFrame page={page}><ConsumerChat /></ConsumerFrame>;
    case "ConsumerVideo":
      return <ConsumerFrame page={page}><ConsumerVideoPage /></ConsumerFrame>;
    default:
      return null;
  }
}
